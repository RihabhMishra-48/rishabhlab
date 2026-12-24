import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execSync } from 'child_process';
import { ToolStatus } from './types';

export const ENGINE_ROOT = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ENGINE_ROOT, 'data');
export const SCREENSHOTS_DIR = path.join(DATA_DIR, 'screenshots');
export const BACKUPS_DIR = path.join(DATA_DIR, 'backups');
export const REPORTS_DIR = path.join(DATA_DIR, 'reports');
export const DB_PATH = path.join(DATA_DIR, 'findings-db.json');

export function ensureDataDirs(): void {
  for (const dir of [
    DATA_DIR,
    SCREENSHOTS_DIR,
    path.join(SCREENSHOTS_DIR, 'baseline'),
    path.join(SCREENSHOTS_DIR, 'after'),
    path.join(SCREENSHOTS_DIR, 'diff'),
    BACKUPS_DIR,
    REPORTS_DIR,
  ]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

/**
 * Redacts potential secrets, JWTs, API keys, passwords, and bearer tokens
 * so no credential is ever stored or displayed in logs, findings, or reports.
 */
export function redactSecrets(input: string): string {
  if (!input) return input;
  return input
    // JWT tokens (eyJ...)
    .replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, '[REDACTED_JWT]')
    // Bearer tokens
    .replace(/Bearer\s+[A-Za-z0-9._-]{12,}/gi, 'Bearer [REDACTED_TOKEN]')
    // Generic API keys / secret assignments
    .replace(
      /(api[_-]?key|secret|service[_-]?role[_-]?key|password|access[_-]?token|private[_-]?key)\s*([:=])\s*['"`]([^'"`]{6,})['"`]/gi,
      (_m, k, sep) => `${k}${sep}'[REDACTED]'`
    )
    // Google AI / Gemini / GitHub / OpenAI / Resend style keys
    .replace(/\b(AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z_-]{16,}|re_[0-9A-Za-z_-]{16,}|ghp_[0-9A-Za-z]{20,})\b/g, '[REDACTED_KEY]');
}

export function makeFingerprint(parts: (string | number | undefined)[]): string {
  const key = parts
    .map((p) => String(p ?? '').trim().toLowerCase())
    .join('|');
  return crypto.createHash('sha256').update(key).digest('hex').slice(0, 16);
}

export function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}

export function slugifyRoute(route: string): string {
  if (!route || route === '/') return 'home';
  return route.replace(/^\//, '').replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'page';
}

export function listFilesRecursive(
  rootDir: string,
  opts: { exts?: string[]; ignoreDirs?: string[] } = {}
): string[] {
  const ignore = new Set(
    opts.ignoreDirs ?? ['node_modules', '.git', 'dist', 'build', '.next', 'coverage', 'audit-engine', '.agents']
  );
  const exts = opts.exts ? new Set(opts.exts.map((e) => e.toLowerCase())) : null;
  const results: string[] = [];

  function walk(dir: string) {
    if (!fs.existsSync(dir)) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (ignore.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        if (!exts || exts.has(path.extname(entry.name).toLowerCase())) {
          results.push(full);
        }
      }
    }
  }

  walk(rootDir);
  return results.sort();
}

export function findChromiumExecutable(): string | undefined {
  const cacheDir = path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright');
  const candidates: string[] = [];
  if (fs.existsSync(cacheDir)) {
    const entries = fs.readdirSync(cacheDir).sort().reverse();
    for (const entry of entries) {
      if (entry.startsWith('chromium_headless_shell-')) {
        candidates.push(
          path.join(cacheDir, entry, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell'),
          path.join(cacheDir, entry, 'chrome-mac', 'headless_shell'),
          path.join(cacheDir, entry, 'chrome-headless-shell-mac-x64', 'chrome-headless-shell')
        );
      }
      if (entry.startsWith('chromium-')) {
        candidates.push(
          path.join(cacheDir, entry, 'chrome-mac-arm64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
          path.join(cacheDir, entry, 'chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'),
          path.join(cacheDir, entry, 'chrome-mac-x64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing')
        );
      }
    }
  }
  // System Chrome fallback
  candidates.push(
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium'
  );
  return candidates.find((c) => fs.existsSync(c));
}

export function checkCommand(cmd: string, versionFlag = '--version'): { installed: boolean; version?: string } {
  try {
    const out = execSync(`command -v ${cmd}`, { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
    if (!out) return { installed: false };
    try {
      const ver = execSync(`${cmd} ${versionFlag}`, { stdio: ['ignore', 'pipe', 'pipe'], timeout: 5000 })
        .toString()
        .trim()
        .split('\n')[0]
        .slice(0, 80);
      return { installed: true, version: ver || 'installed' };
    } catch {
      return { installed: true, version: 'installed' };
    }
  } catch {
    return { installed: false };
  }
}

export function detectAllTools(): ToolStatus[] {
  const specs: { name: string; command: string; purpose: string; flag?: string; localNodePkg?: string }[] = [
    { name: 'Playwright', command: 'playwright', purpose: 'Browser crawling, interactions, screenshots, console/network QA', localNodePkg: 'playwright' },
    { name: 'axe-core', command: 'axe', purpose: 'Automated WCAG 2.1 AA accessibility testing via @axe-core/playwright', localNodePkg: '@axe-core/playwright' },
    { name: 'pixelmatch', command: 'pixelmatch', purpose: 'Pixel-diff visual regression comparisons', localNodePkg: 'pixelmatch' },
    { name: 'Vitest', command: 'vitest', purpose: 'Unit, component, and regression testing', localNodePkg: 'vitest' },
    { name: 'npm audit', command: 'npm', flag: '--version', purpose: 'Dependency vulnerability checks' },
    { name: 'Lighthouse', command: 'lighthouse', purpose: 'Performance, Core Web Vitals, Accessibility, Best Practices, SEO' },
    { name: 'Lighthouse CI', command: 'lhci', purpose: 'Performance regression tracking' },
    { name: 'Semgrep', command: 'semgrep', purpose: 'Static source-code security & XSS/injection analysis' },
    { name: 'Gitleaks', command: 'gitleaks', flag: 'version', purpose: 'Git history & credential secret scanning' },
    { name: 'Trivy', command: 'trivy', flag: '--version', purpose: 'Dependency, config, and supply-chain vulnerability checks' },
    { name: 'OWASP ZAP', command: 'zap.sh', flag: '-version', purpose: 'Passive web security, HTTP headers, and cookie analysis' },
    { name: 'Supabase CLI', command: 'supabase', purpose: 'Local Supabase, RLS testing, migration analysis, DB lint' },
  ];

  return specs.map((s) => {
    if (s.localNodePkg) {
      const pkgPath = path.join(ENGINE_ROOT, 'node_modules', s.localNodePkg, 'package.json');
      if (fs.existsSync(pkgPath)) {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
        return {
          name: s.name,
          command: s.command,
          installed: true,
          version: pkg.version,
          purpose: s.purpose,
          status: 'available',
        };
      }
    }
    const found = checkCommand(s.command, s.flag ?? '--version');
    return {
      name: s.name,
      command: s.command,
      installed: found.installed,
      version: found.version,
      purpose: s.purpose,
      status: found.installed ? 'available' : 'unavailable',
      notes: found.installed ? undefined : `Not installed on host; built-in deterministic fallback checks will run where applicable.`,
    };
  });
}

export function isGitRepo(dir: string): boolean {
  try {
    execSync('git rev-parse --is-inside-work-tree', { cwd: dir, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

export function makeUnifiedDiff(file: string, before: string, after: string): string {
  const bLines = before.split('\n');
  const aLines = after.split('\n');
  const out = [`--- a/${file}`, `+++ b/${file}`, `@@ -1,${bLines.length} +1,${aLines.length} @@`];
  for (const l of bLines) out.push(`-${l}`);
  for (const l of aLines) out.push(`+${l}`);
  return out.join('\n');
}
