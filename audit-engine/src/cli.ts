import path from 'path';
import { discoverApplication, writeInventoryMarkdown } from './discovery';
import { runFullAudit } from './orchestrator';
import { applyApprovedRemediations } from './remediator';
import { exportAllReports } from './reporter';
import { FindingsStore } from './store';
import { ENGINE_ROOT } from './utils';

const args = process.argv.slice(2);
const command = args[0] || 'audit';

function getFlag(name: string): string | undefined {
  const idx = args.indexOf(`--${name}`);
  return idx >= 0 ? args[idx + 1] : undefined;
}

async function main() {
  const store = new FindingsStore();
  const repoPath = path.resolve(getFlag('repo') || path.resolve(ENGINE_ROOT, '..'));
  const targetUrl = getFlag('url');
  const name = getFlag('name') || path.basename(repoPath);
  const mode = (getFlag('mode') as 'baseline' | 'after') || 'baseline';

  const project = store.upsertProject({
    name,
    repoPath,
    websiteUrl: targetUrl,
    stagingUrl: targetUrl,
  });

  if (command === 'discover') {
    const discovery = discoverApplication(project);
    const files = writeInventoryMarkdown(discovery, path.join(repoPath, 'docs/audit'));
    console.log(`Discovered ${discovery.routes.length} routes, ${discovery.apiEndpoints.length} API endpoints, ${discovery.database.tables.length} tables.`);
    console.log('Wrote:', files.join('\n  '));
    return;
  }

  if (command === 'audit') {
    const run = await runFullAudit(store, project, {
      targetUrl,
      mode,
      onProgress: (ev) => console.log(`[${ev.phase}] ${ev.specialist}: ${ev.message}`),
    });
    console.log('\n=== AUDIT COMPLETE ===');
    console.log(`Run ID: ${run.id}`);
    console.log(`Findings: ${run.summary.total} (P0:${run.summary.bySeverity.P0} P1:${run.summary.bySeverity.P1} P2:${run.summary.bySeverity.P2} P3:${run.summary.bySeverity.P3} P4:${run.summary.bySeverity.P4})`);
    console.log(`Routes audited: ${run.routesAudited.length} | Untested: ${run.untestedRoutes.length}`);
    return;
  }

  if (command === 'report') {
    const out = await exportAllReports(store, ['json', 'md', 'html', 'pdf']);
    console.log('Exported reports:', out);
    return;
  }

  if (command === 'remediate') {
    const batch = await applyApprovedRemediations(store, project);
    console.log('Remediation batch:', JSON.stringify(batch, null, 2));
    return;
  }

  console.error(`Unknown command: ${command}. Use: discover | audit | report | remediate`);
  process.exit(1);
}

main().catch((err) => {
  console.error('CLI error:', err);
  process.exit(1);
});
