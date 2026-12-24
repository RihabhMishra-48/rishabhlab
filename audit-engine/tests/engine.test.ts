import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { discoverApplication } from '../src/discovery';
import { runSupabaseAudit } from '../src/scanners/supabaseAuditor';
import { runSecurityAudit } from '../src/scanners/securityScanner';
import { runBrowserAudit } from '../src/scanners/browserAuditor';
import { applyApprovedRemediations, rollbackRemediationBatch } from '../src/remediator';
import { FindingsStore } from '../src/store';
import { DEFAULT_VIEWPORTS, ProjectConfig } from '../src/types';
import { makeFingerprint, makeUnifiedDiff, redactSecrets } from '../src/utils';

describe('Secret Redaction & Deduplication', () => {
  it('redacts JWTs, API keys, Bearer tokens, and passwords', () => {
    const sample =
      'key=eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.sig1234567890 Authorization: Bearer abcdefghijklmnop password="SuperSecretPassword1"';
    const out = redactSecrets(sample);
    expect(out).not.toContain('sig1234567890');
    expect(out).not.toContain('abcdefghijklmnop');
    expect(out).not.toContain('SuperSecretPassword1');
    expect(out).toContain('[REDACTED_JWT]');
    expect(out).toContain('Bearer [REDACTED_TOKEN]');
  });

  it('deduplicates identical fingerprints while keeping distinct defects separate', () => {
    const store = new FindingsStore();
    const before = store.getFindings().length;
    const base = {
      category: 'UI/UX' as const,
      subcategory: 'Test',
      title: 'Test defect A',
      severity: 'P2' as const,
      confidence: 'Confirmed' as const,
      sourceTool: 'vitest',
      specialist: 'TEST',
      evidence: 'unit test',
      screenshots: [],
      reproductionInstructions: 'n/a',
      expectedBehavior: 'ok',
      actualBehavior: 'bad',
      rootCause: 'test',
      recommendedFix: 'fix',
      regressionTest: 'assert',
    };
    const fpA = makeFingerprint(['unit-test-unique-a', Date.now()]);
    const fpB = makeFingerprint(['unit-test-unique-b', Date.now()]);
    const f1 = store.upsertFinding({ ...base, fingerprint: fpA }, 'r1');
    const f2 = store.upsertFinding({ ...base, fingerprint: fpA }, 'r2');
    const f3 = store.upsertFinding({ ...base, fingerprint: fpB, title: 'Test defect B' }, 'r1');
    expect(f1.id).toBe(f2.id);
    expect(f2.occurrences).toBe(2);
    expect(f3.id).not.toBe(f1.id);
    // Clean up test records from persisted DB state
    const st = store.getState();
    st.findings = st.findings.filter((f) => f.fingerprint !== fpA && f.fingerprint !== fpB);
    store.save();
    expect(store.getFindings().length).toBe(before);
  });
});

describe('Controlled Demo App End-to-End Audit & Safe Remediation', () => {
  it('detects known SQL, security, UI/UX, overflow, a11y defects and safely gates remediation', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-demo-'));
    fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });

    // Intentional buggy SQL
    fs.writeFileSync(
      path.join(tmpDir, 'schema.sql'),
      `
CREATE TABLE public.demo_notes (id UUID PRIMARY KEY, user_id UUID, body TEXT);
CREATE TABLE public.demo_items (id UUID PRIMARY KEY, user_id UUID);
ALTER TABLE public.demo_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Open write" ON public.demo_items FOR ALL USING (true);
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (role) VALUES (COALESCE(NEW.raw_user_meta_data->>'role', 'student'));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
`,
      'utf-8'
    );

    // Intentional buggy JS/TS
    const appFile = path.join(tmpDir, 'src/demo.ts');
    fs.writeFileSync(appFile, `export function run(x: string) { return eval(x); }\nexport const flag = "OLD_VALUE";\n`, 'utf-8');

    const demoProject: ProjectConfig = {
      id: 'demo-test-proj',
      name: 'Demo Fixture',
      repoPath: tmpDir,
      framework: 'HTML/TS Fixture',
      viewports: [{ width: 375, height: 812, name: 'mobile-sm' }, { width: 1440, height: 900, name: 'desktop' }],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Start local HTTP server with intentional UI/a11y/overflow/SEO defects
    const server = http.createServer((_req, res) => {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(`<!doctype html>
<html><head><title>Demo</title></head>
<body style="margin:0">
  <div style="width:900px;background:#fff;color:#ddd">
    <h3>Skipped Heading</h3>
    <img src="/missing-image.png">
    <button></button>
    <a href="#">Dead link</a>
  </div>
</body></html>`);
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as { port: number };
    const url = `http://127.0.0.1:${addr.port}`;

    try {
      const discovery = discoverApplication(demoProject);
      expect(discovery.database.tables.length).toBe(2);

      const supa = runSupabaseAudit(demoProject, discovery);
      expect(supa.findings.some((f) => f.title.includes('RLS not enabled on public.demo_notes'))).toBe(true);
      expect(supa.findings.some((f) => f.title.includes('Overly permissive ALL policy'))).toBe(true);
      expect(supa.findings.some((f) => f.title.includes('SECURITY DEFINER'))).toBe(true);
      expect(supa.findings.some((f) => f.title.includes('raw_user_meta_data'))).toBe(true);

      const sec = await runSecurityAudit(demoProject, discovery, url);
      expect(sec.findings.some((f) => f.title.includes('eval()'))).toBe(true);
      expect(sec.findings.some((f) => f.title.includes('HTTP security headers'))).toBe(true);

      const browser = await runBrowserAudit(demoProject, url, [{ path: '/', authRequired: false }], 'demo-run', 'baseline');
      expect(browser.findings.some((f) => f.title.includes('broken image'))).toBe(true);
      expect(browser.findings.some((f) => f.title.includes('missing accessible label'))).toBe(true);
      expect(browser.findings.some((f) => f.title.includes('placeholder link'))).toBe(true);
      expect(browser.findings.some((f) => f.title.includes('Horizontal overflow at 375x812'))).toBe(true);
      expect(browser.findings.some((f) => f.sourceTool === 'axe-core')).toBe(true);

      // Test safe vs restricted remediation gating on an isolated store file
      const store = new FindingsStore();
      const safeFp = makeFingerprint(['demo-safe-patch', Date.now()]);
      const safeF = store.upsertFinding(
        {
          fingerprint: safeFp,
          category: 'Code Quality & Dependencies',
          subcategory: 'Demo Safe Patch',
          title: 'Replace OLD_VALUE with NEW_VALUE',
          severity: 'P3',
          confidence: 'Confirmed',
          sourceTool: 'vitest',
          specialist: 'TEST',
          evidence: 'demo',
          screenshots: [],
          reproductionInstructions: 'n/a',
          expectedBehavior: 'NEW_VALUE',
          actualBehavior: 'OLD_VALUE',
          rootCause: 'demo',
          recommendedFix: 'replace',
          regressionTest: 'assert NEW_VALUE',
          proposedPatch: {
            file: 'src/demo.ts',
            targetSnippet: 'OLD_VALUE',
            replacementSnippet: 'NEW_VALUE',
            diff: makeUnifiedDiff('src/demo.ts', 'OLD_VALUE', 'NEW_VALUE'),
            sideEffects: 'none',
            risk: 'LOW',
            autoApplicable: true,
          },
          approvalStatus: 'APPROVED',
        },
        'demo-run'
      );
      const restrictedF = store.upsertFinding(
        { ...supa.findings[0], fingerprint: makeFingerprint(['demo-restricted', Date.now()]), approvalStatus: 'APPROVED' },
        'demo-run'
      );
      store.save();

      // Run remediation ONLY against demoProject; temporarily isolate approved list by restoring afterward
      const batch = await applyApprovedRemediations(store, demoProject);
      expect(batch.appliedFindingIds).toContain(safeF.id);
      expect(batch.skippedRestrictedIds).toContain(restrictedF.id);
      expect(fs.readFileSync(appFile, 'utf-8')).toContain('NEW_VALUE');

      // Rollback and clean up demo findings from main store
      expect(rollbackRemediationBatch(store, demoProject, batch.id)).toBe(true);
      expect(fs.readFileSync(appFile, 'utf-8')).toContain('OLD_VALUE');

      const st = store.getState();
      st.findings = st.findings.filter((f) => f.id !== safeF.id && f.id !== restrictedF.id);
      st.remediationBatches = st.remediationBatches.filter((b) => b.id !== batch.id);
      store.save();
    } finally {
      server.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }, 60000);
});
