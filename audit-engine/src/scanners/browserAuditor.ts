import fs from 'fs';
import path from 'path';
import { chromium, Browser, Page } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { ProjectConfig, ScreenshotRef, VisualComparison } from '../types';
import {
  SCREENSHOTS_DIR,
  ensureDataDirs,
  findChromiumExecutable,
  makeFingerprint,
  slugifyRoute,
} from '../utils';
import { FindingCandidate } from './supabaseAuditor';

export interface BrowserAuditResult {
  findings: FindingCandidate[];
  routesAudited: string[];
  untestedRoutes: string[];
  visualComparisons: VisualComparison[];
  checksRun: number;
  checksFailed: number;
  bundleSizeKb?: number;
  cssSizeKb?: number;
  untestedAreas: string[];
}

export async function runBrowserAudit(
  project: ProjectConfig,
  targetUrl: string,
  routes: { path: string; authRequired: boolean }[],
  runId: string,
  mode: 'baseline' | 'after' = 'baseline',
  onProgress?: (msg: string, route?: string, specialist?: string) => void
): Promise<BrowserAuditResult> {
  ensureDataDirs();
  const findings: FindingCandidate[] = [];
  const routesAudited: string[] = [];
  const untestedRoutes: string[] = [];
  const visualComparisons: VisualComparison[] = [];
  const untestedAreas: string[] = [];
  let checksRun = 0;
  let checksFailed = 0;

  // Measure production entry JS chunk size (respecting code-splitting) and total CSS
  let bundleSizeKb: number | undefined;
  let cssSizeKb: number | undefined;
  const distDir = path.join(project.repoPath, project.clientDir || 'client', 'dist');
  const assetsDir = path.join(distDir, 'assets');
  if (fs.existsSync(assetsDir)) {
    let entryJsBytes = 0;
    let totalJsBytes = 0;
    let cssBytes = 0;
    const indexHtmlPath = path.join(distDir, 'index.html');
    const indexHtml = fs.existsSync(indexHtmlPath) ? fs.readFileSync(indexHtmlPath, 'utf-8') : '';
    const entryMatch = indexHtml.match(/src="\/assets\/([^"]+\.js)"/);
    const entryFile = entryMatch?.[1];
    for (const f of fs.readdirSync(assetsDir)) {
      const sz = fs.statSync(path.join(assetsDir, f)).size;
      if (f.endsWith('.js')) {
        totalJsBytes += sz;
        if (entryFile && f === entryFile) entryJsBytes = sz;
      }
      if (f.endsWith('.css')) cssBytes += sz;
    }
    const measuredBytes = entryJsBytes > 0 ? entryJsBytes : totalJsBytes;
    bundleSizeKb = Math.round((measuredBytes / 1024) * 10) / 10;
    const totalJsKb = Math.round((totalJsBytes / 1024) * 10) / 10;
    cssSizeKb = Math.round((cssBytes / 1024) * 10) / 10;
    checksRun++;
    if (bundleSizeKb > 500) {
      checksFailed++;
      findings.push({
        fingerprint: makeFingerprint(['perf', 'large-js-bundle']),
        category: 'Performance',
        subcategory: 'Bundle Size',
        title: `Oversized initial JavaScript entry chunk (${bundleSizeKb} kB)`,
        severity: bundleSizeKb > 1200 ? 'P1' : 'P2',
        confidence: 'Confirmed',
        sourceTool: 'vite-bundle-analyzer',
        specialist: 'AGENT 6: PERFORMANCE AUDITOR',
        affectedFile: `${project.clientDir || 'client'}/vite.config.ts`,
        evidence: `Initial entry chunk is ${bundleSizeKb} kB (total across all lazy chunks: ${totalJsKb} kB; CSS: ${cssSizeKb} kB).`,
        screenshots: [],
        reproductionInstructions: `Run \`npm run build --prefix ${project.clientDir || 'client'}\` and inspect entry chunk size.`,
        expectedBehavior: `Initial JS entry chunk should be <500 kB with routes lazy-loaded.`,
        actualBehavior: `Entry chunk is ${bundleSizeKb} kB.`,
        rootCause: `Routes eagerly imported without code-splitting.`,
        recommendedFix: `Convert heavy routes to React.lazy() and configure manualChunks.`,
        regressionTest: `Rebuild production bundle and verify initial entry chunk is <500 kB.`,
      });
    }
  }

  // Filter out parameterized routes (e.g., /learn/:track/:slug) for direct crawl
  const concreteRoutes = routes.filter((r) => !r.path.includes(':'));
  const paramRoutes = routes.filter((r) => r.path.includes(':'));
  for (const pr of paramRoutes) {
    untestedRoutes.push(`${pr.path} (parameterized route requires real entity ID)`);
  }

  const executablePath = findChromiumExecutable();
  let browser: Browser | null = null;

  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: executablePath || undefined,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    // Public routes + unauthenticated redirect verification for protected routes
    const routesToVisit = concreteRoutes.slice(0, 14);
    const desktopViewport = { width: 1440, height: 900 };
    const mobileViewport = { width: 375, height: 812 };
    const allViewports = project.viewports;

    for (const route of routesToVisit) {
      const url = `${targetUrl.replace(/\/$/, '')}${route.path}`;
      const slug = slugifyRoute(route.path);
      onProgress?.(`Auditing route ${route.path}`, route.path, 'AGENT 1: UI/UX AUDITOR');

      const context = await browser.newContext({ viewport: desktopViewport });
      const page: Page = await context.newPage();

      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      const failedRequests: string[] = [];

      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text().slice(0, 220));
      });
      page.on('pageerror', (err) => pageErrors.push(err.message.slice(0, 220)));
      page.on('response', (res) => {
        if (res.status() >= 400 && !res.url().includes('favicon.ico')) {
          failedRequests.push(`${res.status()} ${res.url().slice(0, 140)}`);
        }
      });

      try {
        await page.goto(url, { waitUntil: 'networkidle', timeout: 20000 }).catch(() =>
          page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 })
        );
        await page.waitForTimeout(1200);
        // Wait briefly if a loading spinner is still checking auth session
        const bodyTxt = await page.textContent('body').catch(() => '');
        if (bodyTxt?.includes('Loading ')) {
          await page.waitForTimeout(2500);
        }
        const landedPath = new URL(page.url()).pathname;

        // If protected route redirected to login, verify redirect worked cleanly (PASS!)
        if (route.authRequired && (landedPath === '/login' || landedPath === '/')) {
          checksRun++;
          routesAudited.push(route.path);
          await context.close();
          continue;
        }

        if (route.authRequired && landedPath === route.path) {
          checksRun++;
          checksFailed++;
          findings.push({
            fingerprint: makeFingerprint(['auth', 'unprotected-client-route', route.path]),
            category: 'Auth & Authorization',
            subcategory: 'Protected Route Guard',
            title: `Protected route ${route.path} rendered without redirecting unauthenticated user`,
            severity: 'P0',
            confidence: 'Confirmed',
            sourceTool: 'playwright-functional-qa',
            specialist: 'AGENT 3: FUNCTIONAL QA AUDITOR',
            affectedRoute: route.path,
            evidence: `Unauthenticated browser navigation to ${url} stayed at ${landedPath}.`,
            screenshots: [],
            reproductionInstructions: `Open incognito window and navigate to ${url}.`,
            expectedBehavior: `Protected routes should redirect unauthenticated visitors to /login.`,
            actualBehavior: `Stayed on ${landedPath}.`,
            rootCause: `ProtectedRoute guard did not redirect or auth check defaulted to authenticated.`,
            recommendedFix: `Verify ProtectedRoute handles null/loading auth state strictly and redirects to /login.`,
            regressionTest: `Navigate to ${route.path} without session cookie/localStorage and assert URL ends with /login.`,
          });
        }

        routesAudited.push(route.path);

        // Screenshot capture (baseline or after) at desktop
        const ssDir = path.join(SCREENSHOTS_DIR, mode, runId);
        fs.mkdirSync(ssDir, { recursive: true });
        const desktopFile = `${slug}__1440x900.png`;
        const desktopFullPath = path.join(ssDir, desktopFile);
        await page.screenshot({ path: desktopFullPath, fullPage: true });
        const desktopRef: ScreenshotRef = {
          label: `${route.path} (1440x900)`,
          viewport: '1440x900',
          path: desktopFullPath,
          relativeUrl: `/screenshots/${mode}/${runId}/${desktopFile}`,
          kind: mode,
        };

        // 1. Functional QA: Console & Page errors
        checksRun++;
        if (pageErrors.length > 0 || consoleErrors.length > 0) {
          checksFailed++;
          findings.push({
            fingerprint: makeFingerprint(['functional', 'console-errors', route.path]),
            category: 'Functional',
            subcategory: 'Runtime Errors',
            title: `Runtime / console error(s) detected on ${route.path}`,
            severity: pageErrors.length > 0 ? 'P1' : 'P2',
            confidence: 'Confirmed',
            sourceTool: 'playwright-functional-qa',
            specialist: 'AGENT 3: FUNCTIONAL QA AUDITOR',
            affectedRoute: route.path,
            evidence: `pageErrors=${JSON.stringify(pageErrors.slice(0, 3))}; consoleErrors=${JSON.stringify(consoleErrors.slice(0, 3))}`,
            screenshots: [desktopRef],
            reproductionInstructions: `Open ${url} with DevTools Console open.`,
            expectedBehavior: `Zero uncaught runtime or console errors on page load.`,
            actualBehavior: `${pageErrors.length} page error(s) and ${consoleErrors.length} console error(s) recorded.`,
            rootCause: `Unhandled runtime error or failed client request during initial render.`,
            recommendedFix: `Inspect stack trace and add proper error handling/null guards.`,
            regressionTest: `Load ${route.path} in Playwright and assert consoleErrors.length === 0 && pageErrors.length === 0.`,
          });
        }

        // 2. Functional QA: Network 4xx/5xx failures
        checksRun++;
        if (failedRequests.length > 0) {
          checksFailed++;
          findings.push({
            fingerprint: makeFingerprint(['functional', 'network-errors', route.path]),
            category: 'Functional',
            subcategory: 'Network Failures',
            title: `Failed HTTP request(s) (${failedRequests.length}) on ${route.path}`,
            severity: failedRequests.some((r) => r.startsWith('5')) ? 'P1' : 'P2',
            confidence: 'Confirmed',
            sourceTool: 'playwright-functional-qa',
            specialist: 'AGENT 3: FUNCTIONAL QA AUDITOR',
            affectedRoute: route.path,
            evidence: failedRequests.slice(0, 5).join(' | '),
            screenshots: [desktopRef],
            reproductionInstructions: `Open ${url} and inspect DevTools Network tab for 4xx/5xx responses.`,
            expectedBehavior: `All page assets and API calls should succeed cleanly (2xx/3xx).`,
            actualBehavior: `${failedRequests.length} failed request(s): ${failedRequests[0]}`,
            rootCause: `Missing backend route, offline API proxy, or missing asset.`,
            recommendedFix: `Fix broken URL or handle unconfigured backend API gracefully.`,
            regressionTest: `Navigate to ${route.path} and assert zero unexpected 4xx/5xx network responses.`,
          });
        }

        // 3. UI/UX, Broken Images, Dead Buttons, SEO, & Perf DOM Metrics
        onProgress?.(`Running UI/UX, perf & SEO checks on ${route.path}`, route.path, 'AGENT 1: UI/UX AUDITOR');
        const domAudit = await page.evaluate(() => {
          const docOverflow = document.documentElement.scrollWidth > window.innerWidth + 1;
          const brokenImages = Array.from(document.querySelectorAll('img'))
            .filter((img) => !img.complete || img.naturalWidth === 0)
            .map((img) => img.getAttribute('src') || 'unnamed-img');
          const missingAltImages = Array.from(document.querySelectorAll('img'))
            .filter((img) => !img.hasAttribute('alt') || img.getAttribute('alt')?.trim() === '')
            .filter((img) => img.getAttribute('aria-hidden') !== 'true')
            .map((img) => img.getAttribute('src') || 'unnamed-img');
          const emptyButtons = Array.from(document.querySelectorAll('button'))
            .filter((btn) => {
              const txt = (btn.textContent || '').trim();
              const aria = btn.getAttribute('aria-label') || '';
              const title = btn.getAttribute('title') || '';
              return !txt && !aria && !title;
            })
            .length;
          const headings = Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6')).map((h) =>
            Number(h.tagName[1])
          );
          let headingSkips = 0;
          for (let i = 1; i < headings.length; i++) {
            if (headings[i] - headings[i - 1] > 1) headingSkips++;
          }
          const h1Count = headings.filter((h) => h === 1).length;
          const title = document.title || '';
          const metaDesc = document.querySelector('meta[name="description"]')?.getAttribute('content') || '';
          const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute('href') || '';
          const domNodes = document.querySelectorAll('*').length;
          const navEntry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
          const fcpEntry = performance.getEntriesByName('first-contentful-paint')[0];
          const deadLinks = Array.from(document.querySelectorAll('a[href="#"], a[href=""]')).length;

          return {
            docOverflow,
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
            brokenImages,
            missingAltImages,
            emptyButtons,
            headingSkips,
            h1Count,
            title,
            metaDesc,
            canonical,
            domNodes,
            loadTimeMs: navEntry ? Math.round(navEntry.loadEventEnd || navEntry.domContentLoadedEventEnd) : 0,
            fcpMs: fcpEntry ? Math.round(fcpEntry.startTime) : 0,
            deadLinks,
          };
        });

        checksRun += 4;

        if (domAudit.brokenImages.length > 0) {
          checksFailed++;
          findings.push({
            fingerprint: makeFingerprint(['uiux', 'broken-images', route.path]),
            category: 'UI/UX',
            subcategory: 'Media Integrity',
            title: `${domAudit.brokenImages.length} broken image(s) on ${route.path}`,
            severity: 'P1',
            confidence: 'Confirmed',
            sourceTool: 'playwright-ui-ux-scanner',
            specialist: 'AGENT 1: UI/UX AUDITOR',
            affectedRoute: route.path,
            evidence: `Broken img src values: ${domAudit.brokenImages.slice(0, 5).join(', ')}`,
            screenshots: [desktopRef],
            reproductionInstructions: `Open ${url} and inspect broken <img> tags.`,
            expectedBehavior: `All visible images must load cleanly (naturalWidth > 0).`,
            actualBehavior: `${domAudit.brokenImages.length} image(s) failed to load.`,
            rootCause: `Missing public asset or unreachable external image URL.`,
            recommendedFix: `Host images locally or provide resilient fallback assets.`,
            regressionTest: `Assert all <img> elements on ${route.path} have naturalWidth > 0.`,
          });
        }

        if (domAudit.emptyButtons > 0) {
          checksFailed++;
          findings.push({
            fingerprint: makeFingerprint(['a11y', 'unlabeled-buttons', route.path]),
            category: 'Accessibility',
            subcategory: 'Button Accessible Name',
            title: `${domAudit.emptyButtons} button(s) missing accessible label on ${route.path}`,
            severity: 'P2',
            confidence: 'Confirmed',
            sourceTool: 'playwright-ui-ux-scanner',
            specialist: 'AGENT 7: ACCESSIBILITY AUDITOR',
            affectedRoute: route.path,
            evidence: `Found ${domAudit.emptyButtons} <button> element(s) with empty text content, no aria-label, and no title.`,
            screenshots: [desktopRef],
            reproductionInstructions: `Open ${url} and inspect icon-only buttons in DevTools Accessibility pane.`,
            expectedBehavior: `Every interactive button must have visible text or an aria-label describing its action.`,
            actualBehavior: `${domAudit.emptyButtons} icon-only button(s) lack accessible names.`,
            rootCause: `Icon-only buttons rendered without aria-label.`,
            recommendedFix: `Add descriptive aria-label attributes to all icon-only buttons.`,
            regressionTest: `Run axe-core button-name rule on ${route.path} and assert 0 violations.`,
          });
        }

        if (domAudit.deadLinks > 0) {
          checksFailed++;
          findings.push({
            fingerprint: makeFingerprint(['functional', 'placeholder-links', route.path]),
            category: 'Functional',
            subcategory: 'Broken / Placeholder Links',
            title: `${domAudit.deadLinks} placeholder link(s) (href="#" or empty) on ${route.path}`,
            severity: 'P2',
            confidence: 'Confirmed',
            sourceTool: 'playwright-functional-qa',
            specialist: 'AGENT 3: FUNCTIONAL QA AUDITOR',
            affectedRoute: route.path,
            evidence: `Found ${domAudit.deadLinks} anchor element(s) with href="#" or empty href.`,
            screenshots: [desktopRef],
            reproductionInstructions: `Open ${url} and inspect anchor tags with href="#".`,
            expectedBehavior: `All navigation links should point to real routes or external URLs, or be rendered as <button>.`,
            actualBehavior: `${domAudit.deadLinks} anchor(s) point nowhere.`,
            rootCause: `Placeholder links left in navigation or footer.`,
            recommendedFix: `Wire real routes or convert action triggers to semantic <button type="button">.`,
            regressionTest: `Assert zero a[href="#"] or a[href=""] links exist on ${route.path}.`,
          });
        }

        if (!domAudit.metaDesc || domAudit.h1Count === 0 || domAudit.headingSkips > 0) {
          const issues: string[] = [];
          if (!domAudit.metaDesc) issues.push('missing meta description');
          if (domAudit.h1Count === 0) issues.push('missing <h1>');
          if (domAudit.headingSkips > 0) issues.push(`${domAudit.headingSkips} skipped heading level(s)`);
          findings.push({
            fingerprint: makeFingerprint(['seo', 'semantics', route.path]),
            category: 'SEO',
            subcategory: 'Metadata & Heading Hierarchy',
            title: `SEO/semantic issues on ${route.path}: ${issues.join(', ')}`,
            severity: 'P3',
            confidence: 'Confirmed',
            sourceTool: 'playwright-seo-scanner',
            specialist: 'AGENT 1: UI/UX AUDITOR',
            affectedRoute: route.path,
            evidence: `title="${domAudit.title}", h1Count=${domAudit.h1Count}, headingSkips=${domAudit.headingSkips}, metaDescriptionPresent=${Boolean(domAudit.metaDesc)}, canonicalPresent=${Boolean(domAudit.canonical)}.`,
            screenshots: [],
            reproductionInstructions: `Inspect <head> and heading tags on ${url}.`,
            expectedBehavior: `Each page has one <h1>, logical heading nesting, and a descriptive meta description.`,
            actualBehavior: issues.join(', '),
            rootCause: `Static index.html metadata not updated per route or decorative heading tags used.`,
            recommendedFix: `Ensure one semantic <h1> per page and add route-specific metadata.`,
            regressionTest: `Verify h1Count === 1 and meta description is non-empty on ${route.path}.`,
          });
        }

        if (domAudit.fcpMs > 2500 || domAudit.domNodes > 2000) {
          findings.push({
            fingerprint: makeFingerprint(['perf', 'runtime-metrics', route.path]),
            category: 'Performance',
            subcategory: 'Rendering Metrics',
            title: `Elevated load/DOM metrics on ${route.path} (FCP ${domAudit.fcpMs}ms, ${domAudit.domNodes} DOM nodes)`,
            severity: 'P2',
            confidence: 'Confirmed',
            sourceTool: 'playwright-perf-observer',
            specialist: 'AGENT 6: PERFORMANCE AUDITOR',
            affectedRoute: route.path,
            evidence: `FCP=${domAudit.fcpMs}ms, loadEvent=${domAudit.loadTimeMs}ms, DOM nodes=${domAudit.domNodes}.`,
            screenshots: [],
            reproductionInstructions: `Measure ${url} with PerformanceObserver or Lighthouse.`,
            expectedBehavior: `FCP < 1800ms and lean DOM tree (<1500 nodes).`,
            actualBehavior: `FCP=${domAudit.fcpMs}ms, DOM nodes=${domAudit.domNodes}.`,
            rootCause: `Heavy initial JS/DOM render on landing route.`,
            recommendedFix: `Defer below-the-fold sections and lazy-load heavy components.`,
            regressionTest: `Assert FCP < 1800ms and DOM nodes < 1500 on ${route.path}.`,
          });
        }

        // 4. axe-core automated WCAG 2.1 AA audit
        onProgress?.(`Running axe-core WCAG scan on ${route.path}`, route.path, 'AGENT 7: ACCESSIBILITY AUDITOR');
        try {
          checksRun++;
          const axeResults = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
            .analyze();
          for (const v of axeResults.violations) {
            checksFailed++;
            const sev = v.impact === 'critical' ? 'P1' : v.impact === 'serious' ? 'P2' : 'P3';
            const targetSample = v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ');
            findings.push({
              fingerprint: makeFingerprint(['axe', route.path, v.id]),
              category: 'Accessibility',
              subcategory: `WCAG (${v.id})`,
              title: `[axe] ${v.help} on ${route.path} (${v.nodes.length} node(s))`,
              severity: sev,
              confidence: 'Confirmed',
              sourceTool: 'axe-core',
              specialist: 'AGENT 7: ACCESSIBILITY AUDITOR',
              affectedRoute: route.path,
              evidence: `Rule: ${v.id} (impact: ${v.impact || 'unknown'}). Affected selectors: ${targetSample}. Ref: ${v.helpUrl}`,
              screenshots: [desktopRef],
              reproductionInstructions: `Open ${url} and run axe DevTools against selector(s): ${targetSample}`,
              expectedBehavior: v.description,
              actualBehavior: `${v.nodes.length} element(s) violate axe rule "${v.id}".`,
              rootCause: `Markup/contrast/ARIA gap on ${route.path}.`,
              recommendedFix: v.help,
              regressionTest: `Run @axe-core/playwright on ${route.path} and verify 0 violations for "${v.id}".`,
            });
          }
        } catch (err: any) {
          untestedAreas.push(`axe-core failed on ${route.path}: ${err.message}`);
        }

        // 5. Responsive Viewport Matrix (ALL 7 mandatory viewports!)
        onProgress?.(`Testing 7 responsive viewports on ${route.path}`, route.path, 'AGENT 2: RESPONSIVE DESIGN AUDITOR');
        for (const vp of allViewports) {
          checksRun++;
          await page.setViewportSize({ width: vp.width, height: vp.height });
          await page.waitForTimeout(200);
          const vpCheck = await page.evaluate((w) => {
            const overflow = document.documentElement.scrollWidth > w + 1;
            const smallTargets = w <= 420
              ? Array.from(document.querySelectorAll('button, a'))
                  .filter((el) => {
                    const r = el.getBoundingClientRect();
                    return r.width > 0 && r.height > 0 && (r.width < 32 || r.height < 32);
                  })
                  .length
              : 0;
            return { overflow, scrollWidth: document.documentElement.scrollWidth, smallTargets };
          }, vp.width);

          if (vp.width === mobileViewport.width && vp.height === mobileViewport.height) {
            const mobFile = `${slug}__375x812.png`;
            const mobFullPath = path.join(ssDir, mobFile);
            await page.screenshot({ path: mobFullPath, fullPage: true });
          }

          if (vpCheck.overflow) {
            checksFailed++;
            const ovFile = `${slug}__${vp.width}x${vp.height}.png`;
            const ovFull = path.join(ssDir, ovFile);
            await page.screenshot({ path: ovFull, fullPage: false });
            findings.push({
              fingerprint: makeFingerprint(['responsive', 'overflow', route.path, `${vp.width}x${vp.height}`]),
              category: 'Responsive',
              subcategory: 'Horizontal Overflow',
              title: `Horizontal overflow at ${vp.width}x${vp.height} (${vp.name}) on ${route.path}`,
              severity: vp.width <= 420 ? 'P1' : 'P2',
              confidence: 'Confirmed',
              sourceTool: 'playwright-responsive-scanner',
              specialist: 'AGENT 2: RESPONSIVE DESIGN AUDITOR',
              affectedRoute: route.path,
              evidence: `document.documentElement.scrollWidth (${vpCheck.scrollWidth}px) exceeds viewport width (${vp.width}px) by ${vpCheck.scrollWidth - vp.width}px.`,
              screenshots: [
                {
                  label: `${route.path} (${vp.width}x${vp.height})`,
                  viewport: `${vp.width}x${vp.height}`,
                  path: ovFull,
                  relativeUrl: `/screenshots/${mode}/${runId}/${ovFile}`,
                  kind: mode,
                },
              ],
              reproductionInstructions: `Resize browser to ${vp.width}x${vp.height} on ${url} and scroll horizontally.`,
              expectedBehavior: `Content fits cleanly within ${vp.width}px with zero horizontal scrollbar.`,
              actualBehavior: `Page overflows horizontally to ${vpCheck.scrollWidth}px.`,
              rootCause: `Fixed-width element, wide table/code block, or unclipped transform exceeding mobile viewport.`,
              recommendedFix: `Add overflow-x-auto on wide containers or responsive Tailwind max-w-full / flex-wrap rules.`,
              regressionTest: `Assert document.documentElement.scrollWidth <= ${vp.width + 1} at ${vp.width}x${vp.height} on ${route.path}.`,
            });
          }

          if (vp.width <= 420 && vpCheck.smallTargets > 3) {
            findings.push({
              fingerprint: makeFingerprint(['responsive', 'touch-targets', route.path, vp.width]),
              category: 'Responsive',
              subcategory: 'Mobile Touch Targets',
              title: `${vpCheck.smallTargets} undersized touch targets (<32px) on ${route.path} (${vp.width}x${vp.height})`,
              severity: 'P3',
              confidence: 'Confirmed',
              sourceTool: 'playwright-responsive-scanner',
              specialist: 'AGENT 2: RESPONSIVE DESIGN AUDITOR',
              affectedRoute: route.path,
              evidence: `Detected ${vpCheck.smallTargets} visible buttons/links narrower or shorter than 32px at ${vp.width}x${vp.height}.`,
              screenshots: [],
              reproductionInstructions: `Inspect mobile controls on ${url} at ${vp.width}x${vp.height}.`,
              expectedBehavior: `Interactive mobile tap targets should be comfortably tappable (ideally >=40-44px).`,
              actualBehavior: `${vpCheck.smallTargets} controls are smaller than 32px.`,
              rootCause: `Compact desktop padding reused on mobile breakpoint.`,
              recommendedFix: `Increase mobile tap target padding (min-h-[40px] / min-w-[40px] or p-2.5) where appropriate.`,
              regressionTest: `Verify mobile primary controls meet minimum tap target dimensions at 375x812.`,
            });
          }
        }
      } catch (err: any) {
        untestedRoutes.push(`${route.path} (navigation error: ${err.message})`);
      } finally {
        await context.close();
      }
    }

    // Visual regression comparison if mode === 'after' and baseline exists
    if (mode === 'after') {
      const baselineRoot = path.join(SCREENSHOTS_DIR, 'baseline');
      if (fs.existsSync(baselineRoot)) {
        const baselineRuns = fs.readdirSync(baselineRoot).sort().reverse();
        const latestBase = baselineRuns[0];
        if (latestBase) {
          const baseDir = path.join(baselineRoot, latestBase);
          const afterDir = path.join(SCREENSHOTS_DIR, 'after', runId);
          const diffDir = path.join(SCREENSHOTS_DIR, 'diff', runId);
          fs.mkdirSync(diffDir, { recursive: true });
          for (const file of fs.readdirSync(afterDir)) {
            if (!file.endsWith('.png')) continue;
            const bp = path.join(baseDir, file);
            const ap = path.join(afterDir, file);
            if (!fs.existsSync(bp)) continue;
            const imgA = PNG.sync.read(fs.readFileSync(bp));
            const imgB = PNG.sync.read(fs.readFileSync(ap));
            const w = Math.min(imgA.width, imgB.width);
            const h = Math.min(imgA.height, imgB.height);
            const crop = (img: PNG) => {
              if (img.width === w && img.height === h) return img.data;
              const out = Buffer.alloc(w * h * 4);
              for (let y = 0; y < h; y++) {
                img.data.copy(out, y * w * 4, y * img.width * 4, y * img.width * 4 + w * 4);
              }
              return out;
            };
            const diffPng = new PNG({ width: w, height: h });
            const diffPixels = pixelmatch(crop(imgA), crop(imgB), diffPng.data, w, h, { threshold: 0.1 });
            const dp = path.join(diffDir, file);
            fs.writeFileSync(dp, PNG.sync.write(diffPng));
            const totalPixels = w * h;
            const diffPct = Math.round((diffPixels / totalPixels) * 10000) / 100;
            const [slugPart, vpPart] = file.replace('.png', '').split('__');
            visualComparisons.push({
              route: slugPart === 'home' ? '/' : `/${slugPart}`,
              viewport: vpPart || '1440x900',
              baselinePath: bp,
              afterPath: ap,
              diffPath: dp,
              baselineUrl: `/screenshots/baseline/${latestBase}/${file}`,
              afterUrl: `/screenshots/after/${runId}/${file}`,
              diffUrl: `/screenshots/diff/${runId}/${file}`,
              diffPixels,
              totalPixels,
              diffPercentage: diffPct,
              thresholdExceeded: diffPct > 0.5,
            });
          }
        }
      }
    }
  } catch (err: any) {
    untestedAreas.push(`Playwright launch error: ${err.message}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
  }

  return {
    findings,
    routesAudited,
    untestedRoutes,
    visualComparisons,
    checksRun,
    checksFailed,
    bundleSizeKb,
    cssSizeKb,
    untestedAreas,
  };
}
