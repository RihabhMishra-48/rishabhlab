import cors from 'cors';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { runFullAudit } from './orchestrator';
import { applyApprovedRemediations, rollbackRemediationBatch } from './remediator';
import { buildHtmlReport, buildMarkdownReport, exportAllReports } from './reporter';
import { FindingsStore } from './store';
import { LiveProgressEvent } from './types';
import { ENGINE_ROOT, REPORTS_DIR, SCREENSHOTS_DIR, detectAllTools, ensureDataDirs } from './utils';

ensureDataDirs();
const app = express();
const PORT = Number(process.env.AUDIT_PORT || 4175);
const store = new FindingsStore();
const sseClients = new Set<express.Response>();
let lastProgress: LiveProgressEvent | null = null;
let auditRunning = false;

app.use(cors({ origin: /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/ }));
app.use(express.json({ limit: '4mb' }));

// Static assets: screenshots and exported reports
app.use('/screenshots', express.static(SCREENSHOTS_DIR));
app.use('/reports-files', express.static(REPORTS_DIR));

function broadcastProgress(ev: LiveProgressEvent) {
  lastProgress = ev;
  const payload = `data: ${JSON.stringify(ev)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'audit-engine', auditRunning });
});

app.get('/api/progress/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();
  if (lastProgress) res.write(`data: ${JSON.stringify(lastProgress)}\n\n`);
  sseClients.add(res);
  req.on('close', () => sseClients.delete(res));
});

app.get('/api/state', (_req, res) => {
  store.reload();
  res.json({
    projects: store.getProjects(),
    latestRun: store.getLatestRun() || null,
    runs: store.getRuns().slice(0, 10),
    findings: store.getFindings(),
    summary: store.summarizeFindings(),
    remediationBatches: store.getRemediationBatches(),
    tools: detectAllTools(),
    auditRunning,
    lastProgress,
  });
});

app.post('/api/projects', (req, res) => {
  const { name, repoPath, repoUrl, websiteUrl, stagingUrl, framework, clientDir, serverDir, testAccounts } = req.body || {};
  if (!name || !repoPath) {
    return res.status(400).json({ error: 'name and repoPath are required' });
  }
  const project = store.upsertProject({
    name,
    repoPath: path.resolve(repoPath),
    repoUrl,
    websiteUrl,
    stagingUrl,
    framework,
    clientDir,
    serverDir,
    testAccounts,
  });
  res.json(project);
});

app.get('/api/findings', (req, res) => {
  store.reload();
  const list = store.getFindings({
    severity: req.query.severity as string,
    category: req.query.category as string,
    route: req.query.route as string,
    status: req.query.status as string,
    confidence: req.query.confidence as string,
    approvalStatus: req.query.approvalStatus as string,
    search: req.query.search as string,
  });
  res.json({ total: list.length, findings: list });
});

app.post('/api/findings/:id/approval', (req, res) => {
  const { approvalStatus } = req.body || {};
  if (!['APPROVED', 'REJECTED', 'PENDING'].includes(approvalStatus)) {
    return res.status(400).json({ error: 'Invalid approvalStatus' });
  }
  const updated = store.setApproval(req.params.id, approvalStatus);
  if (!updated) return res.status(404).json({ error: 'Finding not found' });
  res.json(updated);
});

app.post('/api/findings/batch-approval', (req, res) => {
  const { ids, approvalStatus } = req.body || {};
  if (!Array.isArray(ids) || !['APPROVED', 'REJECTED', 'PENDING'].includes(approvalStatus)) {
    return res.status(400).json({ error: 'ids array and valid approvalStatus required' });
  }
  const updated = store.batchApprove(ids, approvalStatus);
  res.json({ updatedCount: updated.length, findings: updated });
});

app.post('/api/audit/start', async (req, res) => {
  if (auditRunning) return res.status(409).json({ error: 'An audit run is already active.' });
  const { projectId, targetUrl, mode } = req.body || {};
  const project = projectId ? store.getProject(projectId) : store.getProjects()[0];
  if (!project) return res.status(400).json({ error: 'Register a project first.' });

  auditRunning = true;
  res.json({ started: true, projectId: project.id });

  runFullAudit(store, project, {
    targetUrl: targetUrl || project.stagingUrl || project.websiteUrl,
    mode: mode === 'after' ? 'after' : 'baseline',
    onProgress: broadcastProgress,
  })
    .catch((err) => console.error('[Audit Run Error]:', err))
    .finally(() => {
      auditRunning = false;
    });
});

app.post('/api/remediate/apply-approved', async (req, res) => {
  const { projectId, allowRestrictedIds } = req.body || {};
  const project = projectId ? store.getProject(projectId) : store.getProjects()[0];
  if (!project) return res.status(400).json({ error: 'No project configured.' });
  const batch = await applyApprovedRemediations(store, project, { allowRestrictedIds });
  res.json(batch);
});

app.post('/api/remediate/rollback/:batchId', (req, res) => {
  const project = store.getProjects()[0];
  if (!project) return res.status(400).json({ error: 'No project configured.' });
  const ok = rollbackRemediationBatch(store, project, req.params.batchId);
  res.json({ rolledBack: ok });
});

app.get('/api/reports/export', async (req, res) => {
  store.reload();
  const format = String(req.query.format || 'json').toLowerCase();
  if (format === 'md') {
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="audit-report.md"');
    return res.send(buildMarkdownReport(store));
  }
  if (format === 'html') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(buildHtmlReport(store));
  }
  if (format === 'pdf') {
    const out = await exportAllReports(store, ['pdf']);
    return res.sendFile(out.pdf);
  }
  res.setHeader('Content-Disposition', 'attachment; filename="audit-report.json"');
  res.json({
    generatedAt: new Date().toISOString(),
    latestRun: store.getLatestRun(),
    summary: store.summarizeFindings(),
    findings: store.getFindings(),
    remediationBatches: store.getRemediationBatches(),
  });
});

// Serve built dashboard
const dashboardDist = path.join(ENGINE_ROOT, 'dashboard/dist');
if (fs.existsSync(dashboardDist)) {
  app.use(express.static(dashboardDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(dashboardDist, 'index.html'));
  });
}

app.listen(PORT, '127.0.0.1', () => {
  console.log(`Audit & Remediation Engine running at http://127.0.0.1:${PORT}`);
});
