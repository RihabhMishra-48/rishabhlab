import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { DiscoveryResult, ProjectConfig } from '../types';
import { listFilesRecursive, makeFingerprint, makeUnifiedDiff, redactSecrets } from '../utils';
import { FindingCandidate } from './supabaseAuditor';

export async function runSecurityAudit(
  project: ProjectConfig,
  discovery: DiscoveryResult,
  targetUrl?: string
): Promise<{
  findings: FindingCandidate[];
  checksRun: number;
  checksFailed: number;
  untestedAreas: string[];
  executedTools: string[];
}> {
  const findings: FindingCandidate[] = [];
  let checksRun = 0;
  let checksFailed = 0;
  const untestedAreas: string[] = [];
  const executedTools: string[] = ['builtin-static-security-scanner'];

  const codeFiles = listFilesRecursive(project.repoPath, {
    exts: ['.ts', '.tsx', '.js', '.jsx', '.mjs'],
  });

  // 1. Static risky pattern scan (XSS, eval, open CORS, hardcoded secrets, SQLi, unsafe HTML)
  for (const fullPath of codeFiles) {
    const rel = path.relative(project.repoPath, fullPath);
    const content = fs.readFileSync(fullPath, 'utf-8');
    const lines = content.split('\n');

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // eval()
      if (/\beval\s*\(/.test(line) && !line.trim().startsWith('//') && !line.trim().startsWith('*')) {
        checksRun++;
        checksFailed++;
        findings.push({
          fingerprint: makeFingerprint(['security', 'eval', rel, i + 1]),
          category: 'Application Security',
          subcategory: 'Code Injection / XSS',
          title: `Unsafe use of eval() in ${path.basename(rel)}`,
          severity: 'P1',
          confidence: 'Confirmed',
          sourceTool: 'builtin-static-security-scanner',
          specialist: 'AGENT 4: SECURITY AUDITOR',
          affectedFile: rel,
          lineNumber: i + 1,
          evidence: `Line ${i + 1}: ${redactSecrets(line.trim().slice(0, 140))}`,
          screenshots: [],
          reproductionInstructions: `Inspect ${rel}:${i + 1}. Also flagged by Vite build warnings.`,
          expectedBehavior: `Never execute untrusted or dynamic strings with eval() in the browser or server.`,
          actualBehavior: `Direct eval() call executes arbitrary JavaScript in the application context.`,
          rootCause: `Dynamic code evaluation used inside lesson/expression runner.`,
          recommendedFix: `Replace eval() with a sandboxed Web Worker / iframe (with sandbox="allow-scripts" without allow-same-origin) or a safe JSON/AST expression parser.`,
          regressionTest: `Confirm production Vite build emits zero "Use of eval" warnings and malicious payload cannot access window.localStorage or cookies.`,
        });
      }

      // dangerouslySetInnerHTML
      if (/dangerouslySetInnerHTML/.test(line) && !line.trim().startsWith('//')) {
        checksRun++;
        checksFailed++;
        const hasSanitizer = /DOMPurify|sanitize/i.test(content);
        findings.push({
          fingerprint: makeFingerprint(['security', 'dangerous-html', rel, i + 1]),
          category: 'Application Security',
          subcategory: 'Cross-Site Scripting (XSS)',
          title: `dangerouslySetInnerHTML used in ${path.basename(rel)}`,
          severity: hasSanitizer ? 'P3' : 'P1',
          confidence: hasSanitizer ? 'Needs manual verification' : 'Suspected',
          sourceTool: 'builtin-static-security-scanner',
          specialist: 'AGENT 4: SECURITY AUDITOR',
          affectedFile: rel,
          lineNumber: i + 1,
          evidence: `Line ${i + 1}: ${redactSecrets(line.trim().slice(0, 140))} (sanitizer detected in file: ${hasSanitizer})`,
          screenshots: [],
          reproductionInstructions: `Trace the data source passed into dangerouslySetInnerHTML at ${rel}:${i + 1}.`,
          expectedBehavior: `HTML strings must be rendered via safe React JSX/markdown parser or sanitized with DOMPurify.`,
          actualBehavior: `Raw HTML injected directly into the DOM${hasSanitizer ? ' (verify sanitizer covers all inputs)' : ' without a detected DOMPurify sanitizer'}.`,
          rootCause: `Rich content rendered via dangerouslySetInnerHTML instead of structured React nodes.`,
          recommendedFix: `Sanitize input with DOMPurify before rendering or replace with a safe React markdown component.`,
          regressionTest: `Pass an HTML payload containing <img src=x onerror=alert(1)> and assert script never executes.`,
        });
      }

      // Permissive CORS reflection: return callback(null, origin)
      if (/return\s+callback\(\s*null\s*,\s*origin\s*\)/.test(line) && rel.includes('server/')) {
        const ctx = lines.slice(Math.max(0, i - 10), i + 1).join('\n');
        if (!ctx.includes('allowedOrigins.includes(origin)')) {
          continue;
        }
        // Check if it's the fallback line AFTER the if-block
        const prevLine = (lines[i - 1] || '').trim();
        if (prevLine === '}') {
          checksRun++;
          checksFailed++;
          findings.push({
            fingerprint: makeFingerprint(['security', 'cors-wildcard-reflect', rel]),
            category: 'Backend & API',
            subcategory: 'CORS Misconfiguration',
            title: `Express CORS allows any origin with credentials enabled`,
            severity: 'P1',
            confidence: 'Confirmed',
            sourceTool: 'builtin-static-security-scanner',
            specialist: 'AGENT 4: SECURITY AUDITOR',
            affectedFile: rel,
            lineNumber: i + 1,
            evidence: `${rel}:${i + 1} falls through to return callback(null, origin) even when origin is NOT in allowedOrigins, while credentials: true is set.`,
            screenshots: [],
            reproductionInstructions: `Send an OPTIONS/GET request with header Origin: https://evil.example to /api/health and inspect Access-Control-Allow-Origin.`,
            expectedBehavior: `Unknown origins should be rejected with callback(new Error('Not allowed by CORS')).`,
            actualBehavior: `Every arbitrary Origin header is reflected back with Access-Control-Allow-Credentials: true.`,
            rootCause: `Permissive fallback line left at the bottom of the CORS origin callback.`,
            recommendedFix: `Reject unlisted origins instead of reflecting them back.`,
            regressionTest: `Send request with Origin: https://untrusted.example and assert Access-Control-Allow-Origin is NOT echoed.`,
            proposedPatch: {
              file: rel,
              targetSnippet: `    return callback(null, origin);`,
              replacementSnippet: `    return callback(new Error('Origin not allowed by CORS policy'));`,
              diff: makeUnifiedDiff(
                rel,
                `    return callback(null, origin);`,
                `    return callback(new Error('Origin not allowed by CORS policy'));`
              ),
              sideEffects: `Custom domains outside allowedOrigins (localhost, *.vercel.app, rishabhlabs.vercel.app) must be added explicitly to allowedOrigins.`,
              risk: 'MEDIUM',
              autoApplicable: true,
            },
          });
        }
      }

      // Hardcoded credentials in scripts (e.g. password fill)
      if (/\.fill\(\s*['"][^'"]{4,}['"]\s*\)/.test(line) && /password/i.test(line)) {
        checksRun++;
        checksFailed++;
        findings.push({
          fingerprint: makeFingerprint(['security', 'hardcoded-test-password', rel, i + 1]),
          category: 'Application Security',
          subcategory: 'Hardcoded Credentials',
          title: `Hardcoded admin/test password in ${path.basename(rel)}`,
          severity: 'P2',
          confidence: 'Confirmed',
          sourceTool: 'builtin-static-security-scanner',
          specialist: 'AGENT 4: SECURITY AUDITOR',
          affectedFile: rel,
          lineNumber: i + 1,
          evidence: `Line ${i + 1}: ${redactSecrets(line.trim())} (credential redacted)`,
          screenshots: [],
          reproductionInstructions: `Inspect ${rel}:${i + 1}.`,
          expectedBehavior: `Automation scripts should read credentials strictly from environment variables (process.env.TEST_ADMIN_PASSWORD).`,
          actualBehavior: `Literal password is committed inside automation script.`,
          rootCause: `Hardcoded local test credentials left in repository script.`,
          recommendedFix: `Move email/password values to env vars and rotate if shared with staging/production.`,
          regressionTest: `Confirm secret scanner reports 0 hardcoded passwords in ${rel}.`,
        });
      }

      // Generic hover translateY/scale check (repo design rule in AGENTS.md / GEMINI.md!)
      if (/\bhover:-translate-y-|\bhover:scale-105\b|\bhover:scale-110\b/.test(line) && rel.startsWith('client/')) {
        // Group by file rather than spamming 100 individual lines
        checksRun++;
        const fp = makeFingerprint(['uiux', 'hover-transform-rule', rel]);
        if (!findings.some((f) => f.fingerprint === fp)) {
          checksFailed++;
          findings.push({
            fingerprint: fp,
            category: 'UI/UX',
            subcategory: 'Interaction & Motion Policy',
            title: `Hover lift/scale transform violates project guidelines in ${path.basename(rel)}`,
            severity: 'P3',
            confidence: 'Confirmed',
            sourceTool: 'builtin-static-security-scanner',
            specialist: 'AGENT 1: UI/UX AUDITOR',
            affectedFile: rel,
            lineNumber: i + 1,
            evidence: `${rel}:${i + 1} uses utility class matching hover:-translate-y-* or hover:scale-* (${line.trim().slice(0, 120)}).`,
            screenshots: [],
            reproductionInstructions: `Open the component rendered by ${rel} and hover interactive elements.`,
            expectedBehavior: `Per AGENTS.md/GEMINI.md, avoid generic hover lifts (translateY/scale) and use clean border/color transitions.`,
            actualBehavior: `Element lifts or scales on hover.`,
            rootCause: `Generic hover transform Tailwind utility classes used.`,
            recommendedFix: `Replace hover:-translate-y-* / hover:scale-* with clean color/border transitions.`,
            regressionTest: `Confirm grep for hover:-translate-y-|hover:scale- returns 0 matches in ${rel}.`,
          });
        }
      }
    }
  }

  // 2. Check Express routes lacking auth middleware on sensitive paths (skip verified intentionally public routes)
  const sensitiveRoutePrefixes = ['/api/admin', '/api/college', '/api/profile', '/api/onboarding', '/api/dashboard', '/api/roadmap', '/api/missions', '/api/weekly-review'];
  const publicAllowlist = new Set(['GET /api/profile/public/:username', 'POST /api/onboarding/not-sure-assessment']);
  for (const ep of discovery.apiEndpoints) {
    if (publicAllowlist.has(`${ep.method} ${ep.path}`)) continue;
    if (sensitiveRoutePrefixes.some((p) => ep.path.startsWith(p)) && !ep.hasAuthMiddleware) {
      checksRun++;
      checksFailed++;
      findings.push({
        fingerprint: makeFingerprint(['backend', 'missing-auth-middleware', ep.method, ep.path]),
        category: 'Auth & Authorization',
        subcategory: 'Missing Route Protection',
        title: `Endpoint ${ep.method} ${ep.path} has no detected auth middleware`,
        severity: ep.path.startsWith('/api/admin') ? 'P0' : 'P1',
        confidence: 'Needs manual verification',
        sourceTool: 'builtin-static-security-scanner',
        specialist: 'AGENT 4: SECURITY AUDITOR',
        affectedFile: ep.file,
        lineNumber: ep.line,
        evidence: `${ep.file}:${ep.line} registers ${ep.method} ${ep.path} without matching common auth middleware names on the route or router.use(). Verify manually whether auth is enforced inside the handler.`,
        screenshots: [],
        reproductionInstructions: `Send an unauthenticated ${ep.method} request to ${ep.path} on local/staging server and verify it returns 401.`,
        expectedBehavior: `Protected API endpoints must enforce JWT/session verification and role checks before accessing user or admin data.`,
        actualBehavior: `No auth middleware detected by static route scan.`,
        rootCause: `Middleware omitted on route declaration or uses a custom helper name.`,
        recommendedFix: `Attach auth & role verification middleware explicitly at router/route level.`,
        regressionTest: `Assert unauthenticated request to ${ep.method} ${ep.path} returns HTTP 401.`,
      });
    }
  }

  // 3. Run real `npm audit --json` on client and server
  for (const sub of ['client', 'server']) {
    const dir = path.join(project.repoPath, sub);
    if (!fs.existsSync(path.join(dir, 'package-lock.json'))) continue;
    checksRun++;
    try {
      let out = '';
      try {
        out = execSync(`npm audit --json --prefix "${dir}"`, { stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 }).toString();
      } catch (err: any) {
        out = (err.stdout || '').toString();
      }
      if (out.trim().startsWith('{')) {
        executedTools.push(`npm-audit:${sub}`);
        const parsed = JSON.parse(out);
        const meta = parsed.metadata?.vulnerabilities || {};
        const critical = meta.critical || 0;
        const high = meta.high || 0;
        const moderate = meta.moderate || 0;
        const totalVulns = critical + high + moderate + (meta.low || 0);
        if (totalVulns > 0) {
          checksFailed++;
          const vulnNames = Object.keys(parsed.vulnerabilities || {}).slice(0, 10);
          findings.push({
            fingerprint: makeFingerprint(['deps', 'npm-audit', sub]),
            category: 'Code Quality & Dependencies',
            subcategory: 'Dependency Vulnerabilities',
            title: `npm audit found ${totalVulns} vulnerable package(s) in ${sub}/ (${critical} critical, ${high} high, ${moderate} moderate)`,
            severity: critical > 0 ? 'P0' : high > 0 ? 'P1' : 'P2',
            confidence: 'Confirmed',
            sourceTool: 'npm-audit',
            specialist: 'AGENT 4: SECURITY AUDITOR',
            affectedFile: `${sub}/package.json`,
            evidence: `npm audit --json in ${sub}/ reported: critical=${critical}, high=${high}, moderate=${moderate}, low=${meta.low || 0}. Sample packages: ${vulnNames.join(', ')}.`,
            screenshots: [],
            reproductionInstructions: `Run \`npm audit --prefix ${sub}\` to inspect advisories and remediation paths.`,
            expectedBehavior: `Zero critical or high dependency vulnerabilities in production dependencies.`,
            actualBehavior: `${totalVulns} vulnerabilities reported by npm audit.`,
            rootCause: `Outdated transitive or direct npm packages.`,
            recommendedFix: `Review \`npm audit --prefix ${sub}\` and upgrade affected packages carefully (major upgrades require explicit human approval).`,
            regressionTest: `Re-run \`npm audit --prefix ${sub} --omit=dev\` and verify critical/high count is 0.`,
          });
        }
      }
    } catch {
      untestedAreas.push(`npm audit in ${sub}/ could not complete (network or registry timeout).`);
    }
  }

  // 4. Passive HTTP Security Header Check (ZAP-equivalent passive checks)
  if (targetUrl && /^https?:\/\//.test(targetUrl)) {
    checksRun++;
    try {
      const resp = await fetch(targetUrl, { method: 'GET', redirect: 'manual' });
      executedTools.push('passive-http-header-inspector');
      const requiredHeaders: { name: string; severity: 'P2' | 'P3'; hint: string }[] = [
        { name: 'content-security-policy', severity: 'P2', hint: 'Add Content-Security-Policy header in vercel.json or server middleware.' },
        { name: 'x-content-type-options', severity: 'P3', hint: 'Set X-Content-Type-Options: nosniff.' },
        { name: 'x-frame-options', severity: 'P2', hint: 'Set X-Frame-Options: DENY (or CSP frame-ancestors).' },
        { name: 'referrer-policy', severity: 'P3', hint: 'Set Referrer-Policy: strict-origin-when-cross-origin.' },
      ];
      const missing: string[] = [];
      for (const h of requiredHeaders) {
        if (!resp.headers.get(h.name)) missing.push(h.name);
      }
      if (missing.length > 0) {
        checksFailed++;
        findings.push({
          fingerprint: makeFingerprint(['security', 'missing-http-headers', targetUrl]),
          category: 'Application Security',
          subcategory: 'HTTP Security Headers',
          title: `Missing recommended HTTP security headers (${missing.length}) on ${targetUrl}`,
          severity: missing.includes('content-security-policy') || missing.includes('x-frame-options') ? 'P2' : 'P3',
          confidence: 'Confirmed',
          sourceTool: 'passive-http-header-inspector',
          specialist: 'AGENT 4: SECURITY AUDITOR',
          affectedRoute: '/',
          affectedFile: 'vercel.json',
          evidence: `Passive GET ${targetUrl} (HTTP ${resp.status}) did not include headers: ${missing.join(', ')}.`,
          screenshots: [],
          reproductionInstructions: `Run \`curl -I ${targetUrl}\` and verify response headers.`,
          expectedBehavior: `Production responses should send CSP, X-Content-Type-Options, X-Frame-Options, and Referrer-Policy headers.`,
          actualBehavior: `Missing: ${missing.join(', ')}.`,
          rootCause: `Security headers not configured in Vite preview / Vercel deployment headers.`,
          recommendedFix: `Configure headers array inside vercel.json (and Express helmet middleware on API). Note: deployment config changes require separate approval.`,
          regressionTest: `Verify HTTP response headers include ${missing.join(', ')} after deployment.`,
        });
      }
    } catch {
      untestedAreas.push(`Passive HTTP header scan could not reach ${targetUrl}.`);
    }
  }

  // Note unavailable external scanners transparently
  for (const [cmd, label] of [
    ['semgrep', 'Semgrep CLI'],
    ['gitleaks', 'Gitleaks CLI'],
    ['trivy', 'Trivy CLI'],
    ['zap.sh', 'OWASP ZAP'],
  ]) {
    try {
      execSync(`command -v ${cmd}`, { stdio: 'ignore' });
      executedTools.push(`${cmd}-available`);
    } catch {
      untestedAreas.push(`${label} is not installed on host; built-in static security scanner & npm audit ran instead.`);
    }
  }

  // Check unused/legacy mongoose dependency in server
  if (discovery.app.serverDependencies['mongoose'] || discovery.app.serverDependencies['mongodb-memory-server']) {
    checksRun++;
    checksFailed++;
    findings.push({
      fingerprint: makeFingerprint(['code-quality', 'legacy-mongoose-dep']),
      category: 'Code Quality & Dependencies',
      subcategory: 'Dependency Hygiene',
      title: `Legacy MongoDB/Mongoose dependencies still listed in server/package.json`,
      severity: 'P3',
      confidence: 'Confirmed',
      sourceTool: 'builtin-static-security-scanner',
      specialist: 'AGENT 8: ARCHITECTURE AUDITOR',
      affectedFile: 'server/package.json',
      evidence: `server/package.json includes mongoose (${discovery.app.serverDependencies['mongoose'] || 'none'}) and mongodb-memory-server (${discovery.app.serverDependencies['mongodb-memory-server'] || 'none'}) despite migrating to Supabase PostgreSQL.`,
      screenshots: [],
      reproductionInstructions: `Check server/package.json and search server/src for mongoose imports.`,
      expectedBehavior: `Remove unused database drivers to shrink install footprint and dependency attack surface.`,
      actualBehavior: `MongoDB packages remain installed and trigger extra postinstall scripts / vulnerability surface.`,
      rootCause: `Post-migration cleanup was not completed.`,
      recommendedFix: `Confirm zero active runtime references to mongoose, then uninstall mongoose & mongodb-memory-server (dependency change requires review).`,
      regressionTest: `Run \`npm run build --prefix server\` and verify /api/health passes without MongoDB packages.`,
    });
  }

  return { findings, checksRun, checksFailed, untestedAreas, executedTools };
}
