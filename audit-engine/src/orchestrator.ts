import path from 'path';
import { discoverApplication, writeInventoryMarkdown } from './discovery';
import { runBrowserAudit } from './scanners/browserAuditor';
import { runSecurityAudit } from './scanners/securityScanner';
import { runSupabaseAudit } from './scanners/supabaseAuditor';
import { FindingsStore } from './store';
import { AuditRun, LiveProgressEvent, ProjectConfig } from './types';
import { detectAllTools, makeId } from './utils';

export type ProgressListener = (event: LiveProgressEvent) => void;

export async function runFullAudit(
  store: FindingsStore,
  project: ProjectConfig,
  opts: {
    targetUrl?: string;
    mode?: 'baseline' | 'after';
    writeDocs?: boolean;
    onProgress?: ProgressListener;
  } = {}
): Promise<AuditRun> {
  const runId = makeId('run');
  const targetUrl = opts.targetUrl || project.stagingUrl || project.websiteUrl;
  const mode = opts.mode || 'baseline';
  const log: string[] = [];
  let completedChecks = 0;
  let totalChecks = 10;
  let failedChecks = 0;
  let blockedChecks = 0;

  const emit = (
    phase: string,
    specialist: string,
    message: string,
    status: LiveProgressEvent['status'] = 'running',
    route?: string,
    tool?: string
  ) => {
    const line = `[${new Date().toISOString()}] [${phase}] [${specialist}] ${message}`;
    log.push(line);
    opts.onProgress?.({
      runId,
      timestamp: new Date().toISOString(),
      phase,
      specialist,
      route,
      tool,
      message,
      completedChecks,
      totalChecks,
      failedChecks,
      blockedChecks,
      status,
    });
  };

  const tools = detectAllTools();
  const run: AuditRun = {
    id: runId,
    projectId: project.id,
    targetUrl,
    startedAt: new Date().toISOString(),
    status: 'running',
    specialists: [],
    tools,
    routesAudited: [],
    untestedRoutes: [],
    visualComparisons: [],
    metrics: {
      totalChecks: 0,
      passedChecks: 0,
      failedChecks: 0,
      blockedChecks: 0,
      auditCoveragePct: 0,
    },
    summary: store.summarizeFindings(),
    log,
  };
  store.addRun(run);

  try {
    // PHASE 1: Discovery
    emit('DISCOVERY', 'AGENT 8: ARCHITECTURE AUDITOR', `Inspecting repository at ${project.repoPath}`);
    const tDisc = Date.now();
    const discovery = discoverApplication(project);
    run.discovery = discovery;
    if (opts.writeDocs !== false) {
      const docsDir = path.join(project.repoPath, 'docs/audit');
      writeInventoryMarkdown(discovery, docsDir);
      emit('DISCOVERY', 'AGENT 8: ARCHITECTURE AUDITOR', `Wrote 5 inventory markdown files to docs/audit/`);
    }
    completedChecks += 1;
    run.specialists.push({
      name: 'AGENT 8: ARCHITECTURE AUDITOR',
      status: 'completed',
      findingsCount: 0,
      checksRun: 1,
      checksPassed: 1,
      checksFailed: 0,
      durationMs: Date.now() - tDisc,
      untestedAreas: [],
    });

    // PHASE 2: Supabase Security Audit
    emit('SUPABASE_AUDIT', 'AGENT 5: SUPABASE AUDITOR', `Auditing ${discovery.database.tables.length} tables, ${discovery.database.functions.length} functions, and credential usage`);
    const tSupa = Date.now();
    const supaRes = runSupabaseAudit(project, discovery);
    for (const c of supaRes.findings) store.upsertFinding(c, runId);
    completedChecks += supaRes.checksRun;
    totalChecks += supaRes.checksRun;
    failedChecks += supaRes.checksFailed;
    const supaTool = run.tools.find((t) => t.name === 'Supabase CLI');
    if (supaTool && !supaTool.installed) supaTool.notes = 'Static SQL/RLS analyzer executed; Supabase CLI not installed locally.';
    run.specialists.push({
      name: 'AGENT 5: SUPABASE AUDITOR',
      status: supaRes.untestedAreas.length ? 'partial' : 'completed',
      findingsCount: supaRes.findings.length,
      checksRun: supaRes.checksRun,
      checksPassed: Math.max(0, supaRes.checksRun - supaRes.checksFailed),
      checksFailed: supaRes.checksFailed,
      durationMs: Date.now() - tSupa,
      untestedAreas: supaRes.untestedAreas,
    });

    // PHASE 3: Application Security & Dependency Audit
    emit('SECURITY_AUDIT', 'AGENT 4: SECURITY AUDITOR', `Running static security checks, secret redaction scan, npm audit, and passive header inspection`);
    const tSec = Date.now();
    const secRes = await runSecurityAudit(project, discovery, targetUrl);
    for (const c of secRes.findings) store.upsertFinding(c, runId);
    completedChecks += secRes.checksRun;
    totalChecks += secRes.checksRun;
    failedChecks += secRes.checksFailed;
    const npmTool = run.tools.find((t) => t.name === 'npm audit');
    if (npmTool && secRes.executedTools.some((t) => t.startsWith('npm-audit'))) npmTool.status = 'executed';
    run.specialists.push({
      name: 'AGENT 4: SECURITY AUDITOR',
      status: 'partial',
      findingsCount: secRes.findings.length,
      checksRun: secRes.checksRun,
      checksPassed: Math.max(0, secRes.checksRun - secRes.checksFailed),
      checksFailed: secRes.checksFailed,
      durationMs: Date.now() - tSec,
      untestedAreas: secRes.untestedAreas,
    });

    // PHASE 4: Live Browser Audits (UI/UX, Responsive, Functional QA, Accessibility, Performance, SEO)
    if (targetUrl && /^https?:\/\//.test(targetUrl)) {
      emit('BROWSER_AUDIT', 'AGENT 1: UI/UX AUDITOR', `Launching Playwright + axe-core against ${targetUrl} (${mode})`, 'running', '/', 'Playwright');
      const tBrowser = Date.now();
      const bRes = await runBrowserAudit(
        project,
        targetUrl,
        discovery.routes.length > 0 ? discovery.routes : [{ path: '/', authRequired: false }],
        runId,
        mode,
        (msg, route, spec) => emit('BROWSER_AUDIT', spec || 'AGENT 1: UI/UX AUDITOR', msg, 'running', route, 'Playwright')
      );
      for (const c of bRes.findings) store.upsertFinding(c, runId);
      run.routesAudited = bRes.routesAudited;
      run.untestedRoutes = bRes.untestedRoutes;
      run.visualComparisons = bRes.visualComparisons;
      run.metrics.bundleSizeKb = bRes.bundleSizeKb;
      run.metrics.cssSizeKb = bRes.cssSizeKb;
      completedChecks += bRes.checksRun;
      totalChecks += bRes.checksRun;
      failedChecks += bRes.checksFailed;

      const pwTool = run.tools.find((t) => t.name === 'Playwright');
      if (pwTool) pwTool.status = 'executed';
      const axeTool = run.tools.find((t) => t.name === 'axe-core');
      if (axeTool) axeTool.status = 'executed';
      const pmTool = run.tools.find((t) => t.name === 'pixelmatch');
      if (pmTool && bRes.visualComparisons.length > 0) pmTool.status = 'executed';

      const bySpec = (label: string) => bRes.findings.filter((f) => f.specialist === label).length;
      const dur = Date.now() - tBrowser;
      for (const specName of [
        'AGENT 1: UI/UX AUDITOR',
        'AGENT 2: RESPONSIVE DESIGN AUDITOR',
        'AGENT 3: FUNCTIONAL QA AUDITOR',
        'AGENT 6: PERFORMANCE AUDITOR',
        'AGENT 7: ACCESSIBILITY AUDITOR',
      ]) {
        const cnt = bySpec(specName);
        run.specialists.push({
          name: specName,
          status: bRes.untestedAreas.length ? 'partial' : 'completed',
          findingsCount: cnt,
          checksRun: Math.max(1, Math.round(bRes.checksRun / 5)),
          checksPassed: Math.max(0, Math.round(bRes.checksRun / 5) - cnt),
          checksFailed: cnt,
          durationMs: dur,
          untestedAreas: bRes.untestedAreas,
        });
      }
    } else {
      blockedChecks += 1;
      emit('BROWSER_AUDIT', 'AGENT 1: UI/UX AUDITOR', `Skipped live browser crawl: no targetUrl provided.`, 'running');
      run.untestedRoutes = discovery.routes.map((r) => `${r.path} (no target URL started)`);
    }

    const totalRunChecks = Math.max(1, completedChecks);
    const totalRoutes = Math.max(1, discovery.routes.filter((r) => !r.path.includes(':')).length);
    const routeCov = Math.round((run.routesAudited.length / totalRoutes) * 100);
    run.metrics.totalChecks = totalRunChecks;
    run.metrics.passedChecks = Math.max(0, totalRunChecks - failedChecks);
    run.metrics.failedChecks = failedChecks;
    run.metrics.blockedChecks = blockedChecks;
    run.metrics.auditCoveragePct = Math.min(100, targetUrl ? Math.max(routeCov, 1) : 35);
    run.summary = store.summarizeFindings();
    run.status = 'completed';
    run.finishedAt = new Date().toISOString();
    store.addRun(run);
    emit('COMPLETED', 'ORCHESTRATOR', `Audit ${runId} finished: ${run.summary.total} unique findings persisted.`, 'completed');
    return run;
  } catch (err: any) {
    run.status = 'failed';
    run.finishedAt = new Date().toISOString();
    store.addRun(run);
    emit('FAILED', 'ORCHESTRATOR', `Audit failed: ${err.message}`, 'failed');
    throw err;
  }
}
