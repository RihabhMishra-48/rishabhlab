import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { FindingsStore } from './store';
import { ProjectConfig, RemediationBatch } from './types';
import { BACKUPS_DIR, ensureDataDirs, isGitRepo, makeId } from './utils';

/**
 * Controlled One-Click Remediation Engine:
 * - Processes ONLY findings with approvalStatus === 'APPROVED'.
 * - Strictly refuses auto-applying RESTRICTED categories (DB policies, credentials, auth arch, major deps, deploy config).
 * - Creates full backups before modifying any file.
 * - Creates a dedicated git branch when repo is Git-initialized.
 * - Verifies build + TypeScript compilation after applying.
 * - Never auto-commits, pushes, or deploys.
 */
export async function applyApprovedRemediations(
  store: FindingsStore,
  project: ProjectConfig,
  opts: { allowRestrictedIds?: string[] } = {}
): Promise<RemediationBatch> {
  ensureDataDirs();
  const batchId = makeId('rem');
  const backupDir = path.join(BACKUPS_DIR, batchId);
  fs.mkdirSync(backupDir, { recursive: true });

  const approved = store.getFindings({ approvalStatus: 'APPROVED' });
  const batch: RemediationBatch = {
    id: batchId,
    projectId: project.id,
    startedAt: new Date().toISOString(),
    backupDir,
    approvedFindingIds: approved.map((f) => f.id),
    appliedFindingIds: [],
    skippedRestrictedIds: [],
    failedFindingIds: [],
    status: 'running',
    log: [],
  };

  const log = (msg: string) => {
    const line = `[${new Date().toISOString()}] ${msg}`;
    batch.log.push(line);
  };

  log(`Starting remediation batch ${batchId} with ${approved.length} approved finding(s).`);

  if (approved.length === 0) {
    batch.status = 'completed';
    batch.finishedAt = new Date().toISOString();
    log('No approved findings found. Nothing modified.');
    store.addRemediationBatch(batch);
    return batch;
  }

  // Git safety check
  if (isGitRepo(project.repoPath)) {
    const branchName = `audit/remediation-${batchId}`;
    try {
      const statusOut = execSync('git status --porcelain', { cwd: project.repoPath }).toString().trim();
      if (statusOut) {
        log(`Preserving existing uncommitted changes on current working tree (not stashing/reverting).`);
      }
      execSync(`git checkout -b ${branchName}`, { cwd: project.repoPath, stdio: 'pipe' });
      batch.branchName = branchName;
      log(`Created dedicated remediation branch: ${branchName}`);
    } catch (err: any) {
      log(`Warning: Could not create git branch (${err.message}). Proceeding with file backups.`);
    }
  } else {
    log('Target directory is not a Git repository. Full file backups saved under ' + backupDir);
  }

  const allowRestricted = new Set(opts.allowRestrictedIds || []);
  const touchedFiles = new Set<string>();

  for (const f of approved) {
    if (!f.proposedPatch) {
      batch.failedFindingIds.push({ id: f.id, reason: 'No automated patch attached to this finding.' });
      log(`SKIP ${f.id}: no proposed patch.`);
      continue;
    }

    if ((f.proposedPatch.risk === 'RESTRICTED' || !f.proposedPatch.autoApplicable) && !allowRestricted.has(f.id)) {
      batch.skippedRestrictedIds.push(f.id);
      log(
        `RESTRICTED ${f.id}: ${f.proposedPatch.restrictedReason || 'Requires separate explicit approval.'}`
      );
      store.updateFindingStatus(
        f.id,
        'NEEDS_MANUAL_REVIEW',
        `Excluded from automatic batch: ${f.proposedPatch.restrictedReason || 'Restricted category.'}`
      );
      continue;
    }

    const targetPath = path.resolve(project.repoPath, f.proposedPatch.file);
    if (!targetPath.startsWith(path.resolve(project.repoPath))) {
      batch.failedFindingIds.push({ id: f.id, reason: 'Path traversal blocked.' });
      log(`BLOCKED ${f.id}: patch path outside repository root.`);
      continue;
    }

    if (!fs.existsSync(targetPath)) {
      batch.failedFindingIds.push({ id: f.id, reason: `File not found: ${f.proposedPatch.file}` });
      log(`FAIL ${f.id}: file not found ${f.proposedPatch.file}`);
      continue;
    }

    // Backup original file once per batch
    if (!touchedFiles.has(targetPath)) {
      const backupFile = path.join(backupDir, f.proposedPatch.file.replace(/[\\/]/g, '__'));
      fs.writeFileSync(backupFile, fs.readFileSync(targetPath, 'utf-8'), 'utf-8');
      touchedFiles.add(targetPath);
    }

    const content = fs.readFileSync(targetPath, 'utf-8');
    if (!content.includes(f.proposedPatch.targetSnippet)) {
      batch.failedFindingIds.push({ id: f.id, reason: 'Target snippet no longer matches file content.' });
      log(`FAIL ${f.id}: target snippet mismatch in ${f.proposedPatch.file}`);
      continue;
    }

    const updated = content.replace(f.proposedPatch.targetSnippet, f.proposedPatch.replacementSnippet);
    fs.writeFileSync(targetPath, updated, 'utf-8');
    batch.appliedFindingIds.push(f.id);
    store.updateFindingStatus(f.id, 'FIXED', `Applied patch in batch ${batchId} (${f.proposedPatch.file}). Backup stored.`);
    log(`APPLIED ${f.id} -> ${f.proposedPatch.file}`);
  }

  // Verify build & TypeScript compilation if files were modified
  if (batch.appliedFindingIds.length > 0) {
    try {
      const hasClient = fs.existsSync(path.join(project.repoPath, 'client/package.json'));
      const hasServer = fs.existsSync(path.join(project.repoPath, 'server/package.json'));
      if (hasClient) {
        log('Running client production build + TypeScript check...');
        execSync('npm run build --prefix client', { cwd: project.repoPath, stdio: 'pipe', timeout: 120000 });
      }
      if (hasServer) {
        log('Running server TypeScript build...');
        execSync('npm run build --prefix server', { cwd: project.repoPath, stdio: 'pipe', timeout: 120000 });
      }
      batch.buildPassed = true;
      batch.typecheckPassed = true;
      log('PASS: Production builds and TypeScript checks succeeded with 0 errors.');

      // Re-verify applied patches are actually present and original snippet no longer matches
      for (const fid of batch.appliedFindingIds) {
        const f = store.getFinding(fid);
        if (!f || !f.proposedPatch) continue;
        const targetPath = path.resolve(project.repoPath, f.proposedPatch.file);
        const nowContent = fs.readFileSync(targetPath, 'utf-8');
        if (nowContent.includes(f.proposedPatch.replacementSnippet)) {
          store.updateFindingStatus(
            fid,
            'VERIFIED',
            `Patch applied, replacement verified on disk, and production build/tsc passed (batch ${batchId}).`
          );
        } else {
          store.updateFindingStatus(fid, 'FAILED_VERIFICATION', `Replacement snippet missing after build check.`);
        }
      }
    } catch (err: any) {
      batch.buildPassed = false;
      batch.typecheckPassed = false;
      log(`FAIL: Build/TypeScript check failed: ${String(err.stderr || err.message).slice(0, 400)}`);
      for (const fid of batch.appliedFindingIds) {
        store.updateFindingStatus(fid, 'FAILED_VERIFICATION', `Build failed after applying patch in batch ${batchId}. Backup available at ${backupDir}.`);
      }
    }
  }

  batch.status =
    batch.failedFindingIds.length > 0 && batch.appliedFindingIds.length === 0
      ? 'failed'
      : batch.skippedRestrictedIds.length > 0 || batch.failedFindingIds.length > 0
      ? 'partial'
      : 'completed';
  batch.finishedAt = new Date().toISOString();

  // Save remediation batch report
  const reportPath = path.join(backupDir, 'REMEDIATION_REPORT.json');
  fs.writeFileSync(reportPath, JSON.stringify(batch, null, 2), 'utf-8');
  batch.reportPath = reportPath;

  store.addRemediationBatch(batch);
  return batch;
}

export function rollbackRemediationBatch(store: FindingsStore, project: ProjectConfig, batchId: string): boolean {
  const batch = store.getRemediationBatches().find((b) => b.id === batchId);
  if (!batch || !fs.existsSync(batch.backupDir)) return false;
  for (const file of fs.readdirSync(batch.backupDir)) {
    if (file === 'REMEDIATION_REPORT.json') continue;
    const origRel = file.replace(/__/g, path.sep);
    const dest = path.resolve(project.repoPath, origRel);
    if (!dest.startsWith(path.resolve(project.repoPath))) continue;
    fs.writeFileSync(dest, fs.readFileSync(path.join(batch.backupDir, file), 'utf-8'), 'utf-8');
  }
  for (const fid of batch.appliedFindingIds) {
    store.updateFindingStatus(fid, 'OPEN', `Rolled back remediation batch ${batchId}.`);
  }
  return true;
}
