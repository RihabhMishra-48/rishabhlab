import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';
import { FindingsStore } from './store';
import { Finding } from './types';
import { REPORTS_DIR, ensureDataDirs, findChromiumExecutable, redactSecrets } from './utils';

function esc(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildMarkdownReport(store: FindingsStore): string {
  const latest = store.getLatestRun();
  const findings = store.getFindings();
  const summary = store.summarizeFindings();
  const batches = store.getRemediationBatches();

  const lines: string[] = [
    `# Autonomous Website Audit & Remediation Report`,
    ``,
    `- **Generated**: ${new Date().toISOString()}`,
    `- **Latest Run ID**: \`${latest?.id || 'none'}\``,
    `- **Target URL**: ${latest?.targetUrl || 'Static/local only'}`,
    `- **Audit Coverage**: ${latest?.metrics.auditCoveragePct ?? 0}%`,
    `- **Routes Audited**: ${latest?.routesAudited.length ?? 0}`,
    `- **Total Unique Findings**: **${summary.total}** (P0: ${summary.bySeverity.P0}, P1: ${summary.bySeverity.P1}, P2: ${summary.bySeverity.P2}, P3: ${summary.bySeverity.P3}, P4: ${summary.bySeverity.P4})`,
    ``,
    `## Executive Summary`,
    ``,
    `> This report contains evidence-backed findings captured from automated static analysis, SQL/RLS auditing, Playwright browser automation, axe-core accessibility scans, and npm audit. Secrets and credentials are automatically redacted. No claim of complete security or zero defects is made.`,
    ``,
    `## Findings by Category`,
    ``,
    `| Category | Count |`,
    `| :--- | ---: |`,
    ...Object.entries(summary.byCategory).map(([k, v]) => `| ${k} | ${v} |`),
    ``,
    `## Tool Execution Inventory`,
    ``,
    `| Tool | Installed | Status | Version / Notes |`,
    `| :--- | :---: | :---: | :--- |`,
    ...(latest?.tools || []).map((t) => `| ${t.name} | ${t.installed ? 'Yes' : 'No'} | ${t.status} | ${t.version || t.notes || '-'} |`),
    ``,
    `## Detailed Findings (${findings.length})`,
    ``,
  ];

  for (const f of findings) {
    lines.push(`### [${f.severity}] ${f.id} — ${f.title}`);
    lines.push(`- **Category**: ${f.category} / ${f.subcategory}`);
    lines.push(`- **Confidence**: ${f.confidence} | **Status**: \`${f.verificationStatus}\` | **Approval**: \`${f.approvalStatus}\``);
    lines.push(`- **Specialist**: ${f.specialist} | **Tool**: \`${f.sourceTool}\``);
    if (f.affectedRoute) lines.push(`- **Route**: \`${f.affectedRoute}\``);
    if (f.affectedFile) lines.push(`- **File**: \`${f.affectedFile}${f.lineNumber ? `:${f.lineNumber}` : ''}\``);
    lines.push(`- **Evidence**: ${redactSecrets(f.evidence)}`);
    lines.push(`- **Root Cause**: ${f.rootCause}`);
    lines.push(`- **Recommended Fix**: ${f.recommendedFix}`);
    lines.push(`- **Regression Test**: ${f.regressionTest}`);
    if (f.proposedPatch) {
      lines.push(`- **Proposed Patch Risk**: \`${f.proposedPatch.risk}\` (autoApplicable: ${f.proposedPatch.autoApplicable})`);
      lines.push('```diff');
      lines.push(f.proposedPatch.diff);
      lines.push('```');
    }
    lines.push('');
  }

  lines.push(`## Remediation History (${batches.length})`);
  lines.push('');
  if (batches.length === 0) {
    lines.push('No remediation batches executed yet.');
  } else {
    for (const b of batches) {
      lines.push(`- **${b.id}** (${b.status}): applied=${b.appliedFindingIds.length}, restrictedSkipped=${b.skippedRestrictedIds.length}, failed=${b.failedFindingIds.length}, buildPassed=${b.buildPassed}`);
    }
  }

  lines.push('');
  lines.push(`## Untested Areas & Remaining Risks`);
  const allUntested = Array.from(
    new Set([...(latest?.specialists.flatMap((s) => s.untestedAreas) || []), ...(latest?.untestedRoutes || [])])
  );
  if (allUntested.length === 0) {
    lines.push('- None reported.');
  } else {
    for (const u of allUntested) lines.push(`- ${u}`);
  }

  return lines.join('\n');
}

export function buildHtmlReport(store: FindingsStore): string {
  const latest = store.getLatestRun();
  const findings: Finding[] = store.getFindings();
  const summary = store.summarizeFindings();

  const sevColor: Record<string, string> = {
    P0: '#b91c1c',
    P1: '#c2410c',
    P2: '#a16207',
    P3: '#1d4ed8',
    P4: '#475569',
  };

  const rows = findings
    .map(
      (f) => `
      <div class="card">
        <div class="card-head">
          <span class="badge" style="background:${sevColor[f.severity]}">${esc(f.severity)}</span>
          <strong>${esc(f.title)}</strong>
          <span class="meta">${esc(f.category)} · ${esc(f.confidence)} · ${esc(f.verificationStatus)}</span>
        </div>
        <div class="meta-line">
          <span>ID: <code>${esc(f.id)}</code></span>
          ${f.affectedRoute ? `<span>Route: <code>${esc(f.affectedRoute)}</code></span>` : ''}
          ${f.affectedFile ? `<span>File: <code>${esc(f.affectedFile)}${f.lineNumber ? `:${f.lineNumber}` : ''}</code></span>` : ''}
          <span>Tool: <code>${esc(f.sourceTool)}</code></span>
        </div>
        <p><b>Evidence:</b> ${esc(redactSecrets(f.evidence))}</p>
        <p><b>Root Cause:</b> ${esc(f.rootCause)}</p>
        <p><b>Recommended Fix:</b> ${esc(f.recommendedFix)}</p>
        <p><b>Regression Test:</b> ${esc(f.regressionTest)}</p>
        ${f.proposedPatch ? `<pre class="diff">${esc(f.proposedPatch.diff)}</pre>` : ''}
      </div>`
    )
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Audit Report — ${esc(latest?.id || 'latest')}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; max-width: 1080px; margin: 0 auto; padding: 32px; background: #f8fafc; }
  h1 { margin: 0 0 8px; }
  .stats { display: grid; grid-template-columns: repeat(6, 1fr); gap: 12px; margin: 20px 0 28px; }
  .stat { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px; }
  .stat .num { font-size: 24px; font-weight: 700; }
  .stat .lbl { font-size: 12px; color: #64748b; text-transform: uppercase; }
  .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; margin-bottom: 14px; break-inside: avoid; }
  .card-head { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 8px; }
  .badge { color: #fff; font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; }
  .meta { color: #64748b; font-size: 12px; margin-left: auto; }
  .meta-line { display: flex; flex-wrap: wrap; gap: 14px; font-size: 12px; color: #475569; margin-bottom: 8px; }
  code { background: #f1f5f9; padding: 1px 5px; border-radius: 4px; font-size: 12px; }
  p { margin: 6px 0; font-size: 13px; line-height: 1.5; }
  pre.diff { background: #0f172a; color: #e2e8f0; padding: 12px; border-radius: 8px; overflow-x: auto; font-size: 12px; }
</style>
</head>
<body>
  <h1>Autonomous Website Audit &amp; Remediation Report</h1>
  <p style="color:#64748b">Generated ${esc(new Date().toISOString())} · Run <code>${esc(latest?.id || 'none')}</code> · Target: ${esc(latest?.targetUrl || 'Static/local')}</p>
  <div class="stats">
    <div class="stat"><div class="num">${summary.total}</div><div class="lbl">Total</div></div>
    <div class="stat"><div class="num" style="color:#b91c1c">${summary.bySeverity.P0}</div><div class="lbl">P0 Critical</div></div>
    <div class="stat"><div class="num" style="color:#c2410c">${summary.bySeverity.P1}</div><div class="lbl">P1 High</div></div>
    <div class="stat"><div class="num" style="color:#a16207">${summary.bySeverity.P2}</div><div class="lbl">P2 Medium</div></div>
    <div class="stat"><div class="num" style="color:#1d4ed8">${summary.bySeverity.P3}</div><div class="lbl">P3 Low</div></div>
    <div class="stat"><div class="num">${latest?.metrics.auditCoveragePct ?? 0}%</div><div class="lbl">Coverage</div></div>
  </div>
  ${rows}
</body>
</html>`;
}

export async function exportAllReports(
  store: FindingsStore,
  formats: ('json' | 'md' | 'html' | 'pdf')[] = ['json', 'md', 'html', 'pdf']
): Promise<Record<string, string>> {
  ensureDataDirs();
  const written: Record<string, string> = {};

  if (formats.includes('json')) {
    const p = path.join(REPORTS_DIR, 'audit-report.json');
    fs.writeFileSync(
      p,
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          latestRun: store.getLatestRun(),
          summary: store.summarizeFindings(),
          findings: store.getFindings(),
          remediationBatches: store.getRemediationBatches(),
        },
        null,
        2
      ),
      'utf-8'
    );
    written.json = p;
  }

  if (formats.includes('md')) {
    const p = path.join(REPORTS_DIR, 'audit-report.md');
    fs.writeFileSync(p, buildMarkdownReport(store), 'utf-8');
    written.md = p;
  }

  let htmlContent = '';
  if (formats.includes('html') || formats.includes('pdf')) {
    htmlContent = buildHtmlReport(store);
    if (formats.includes('html')) {
      const p = path.join(REPORTS_DIR, 'audit-report.html');
      fs.writeFileSync(p, htmlContent, 'utf-8');
      written.html = p;
    }
  }

  if (formats.includes('pdf')) {
    const p = path.join(REPORTS_DIR, 'audit-report.pdf');
    let browser;
    try {
      browser = await chromium.launch({
        headless: true,
        executablePath: findChromiumExecutable(),
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });
      const page = await browser.newPage();
      await page.setContent(htmlContent, { waitUntil: 'load' });
      await page.pdf({ path: p, format: 'A4', printBackground: true, margin: { top: '12mm', bottom: '12mm', left: '10mm', right: '10mm' } });
      written.pdf = p;
    } finally {
      if (browser) await browser.close().catch(() => {});
    }
  }

  return written;
}
