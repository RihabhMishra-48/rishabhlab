import fs from 'fs';
import {
  AuditRun,
  DEFAULT_VIEWPORTS,
  DatabaseState,
  Finding,
  FindingStatus,
  ProjectConfig,
  RemediationBatch,
  Severity,
} from './types';
import { DB_PATH, ensureDataDirs, makeId, redactSecrets } from './utils';

const EMPTY_STATE: DatabaseState = {
  version: '2.0.0',
  projects: [],
  findings: [],
  runs: [],
  remediationBatches: [],
};

export class FindingsStore {
  private state: DatabaseState;

  constructor() {
    ensureDataDirs();
    this.state = this.load();
  }

  private load(): DatabaseState {
    if (!fs.existsSync(DB_PATH)) {
      return structuredClone(EMPTY_STATE);
    }
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as DatabaseState;
      return {
        version: parsed.version || '2.0.0',
        projects: parsed.projects || [],
        findings: parsed.findings || [],
        runs: parsed.runs || [],
        remediationBatches: parsed.remediationBatches || [],
      };
    } catch {
      return structuredClone(EMPTY_STATE);
    }
  }

  public reload(): void {
    this.state = this.load();
  }

  public save(): void {
    ensureDataDirs();
    const tmp = `${DB_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf-8');
    fs.renameSync(tmp, DB_PATH);
  }

  public getState(): DatabaseState {
    return this.state;
  }

  public upsertProject(input: Partial<ProjectConfig> & { name: string; repoPath: string }): ProjectConfig {
    const existing = this.state.projects.find(
      (p) => p.id === input.id || p.repoPath === input.repoPath
    );
    const now = new Date().toISOString();
    if (existing) {
      Object.assign(existing, input, { updatedAt: now });
      this.save();
      return existing;
    }
    const project: ProjectConfig = {
      id: input.id || makeId('proj'),
      name: input.name,
      repoPath: input.repoPath,
      repoUrl: input.repoUrl,
      websiteUrl: input.websiteUrl,
      stagingUrl: input.stagingUrl,
      framework: input.framework || 'React + Vite + TypeScript + Supabase',
      clientDir: input.clientDir,
      serverDir: input.serverDir,
      testAccounts: input.testAccounts || [],
      viewports: input.viewports || DEFAULT_VIEWPORTS,
      createdAt: now,
      updatedAt: now,
    };
    this.state.projects.push(project);
    this.save();
    return project;
  }

  public getProjects(): ProjectConfig[] {
    return this.state.projects;
  }

  public getProject(id: string): ProjectConfig | undefined {
    return this.state.projects.find((p) => p.id === id);
  }

  /**
   * Inserts or deduplicates a finding by exact fingerprint.
   * Distinct defects in the same component have different fingerprints and stay separate.
   */
  public upsertFinding(
    candidate: Omit<Finding, 'id' | 'occurrences' | 'firstSeenRunId' | 'lastSeenRunId' | 'createdAt' | 'updatedAt' | 'approvalStatus' | 'verificationStatus'> & {
      approvalStatus?: Finding['approvalStatus'];
      verificationStatus?: FindingStatus;
    },
    runId: string
  ): Finding {
    const now = new Date().toISOString();
    const safeEvidence = redactSecrets(candidate.evidence);
    const safeActual = redactSecrets(candidate.actualBehavior);
    const existing = this.state.findings.find((f) => f.fingerprint === candidate.fingerprint);

    if (existing) {
      existing.occurrences += 1;
      existing.lastSeenRunId = runId;
      existing.updatedAt = now;
      existing.evidence = safeEvidence;
      existing.actualBehavior = safeActual;
      if (candidate.screenshots.length > 0) {
        const known = new Set(existing.screenshots.map((s) => `${s.kind}:${s.relativeUrl}`));
        for (const s of candidate.screenshots) {
          if (!known.has(`${s.kind}:${s.relativeUrl}`)) {
            existing.screenshots.push(s);
          }
        }
      }
      if (candidate.proposedPatch && !existing.proposedPatch) {
        existing.proposedPatch = candidate.proposedPatch;
      }
      if (existing.verificationStatus === 'VERIFIED') {
        existing.verificationStatus = 'REOPENED';
      }
      return existing;
    }

    const finding: Finding = {
      ...candidate,
      id: makeId('FND'),
      evidence: safeEvidence,
      actualBehavior: safeActual,
      approvalStatus: candidate.approvalStatus ?? 'PENDING',
      verificationStatus:
        candidate.verificationStatus ??
        (candidate.confidence === 'Needs manual verification' ? 'NEEDS_MANUAL_REVIEW' : 'OPEN'),
      occurrences: 1,
      firstSeenRunId: runId,
      lastSeenRunId: runId,
      createdAt: now,
      updatedAt: now,
    };
    this.state.findings.push(finding);
    return finding;
  }

  public getFindings(filter?: {
    severity?: string;
    category?: string;
    route?: string;
    status?: string;
    confidence?: string;
    approvalStatus?: string;
    search?: string;
  }): Finding[] {
    let list = [...this.state.findings];
    if (filter?.severity) list = list.filter((f) => f.severity === filter.severity);
    if (filter?.category) list = list.filter((f) => f.category === filter.category);
    if (filter?.route) list = list.filter((f) => f.affectedRoute === filter.route);
    if (filter?.status) list = list.filter((f) => f.verificationStatus === filter.status);
    if (filter?.confidence) list = list.filter((f) => f.confidence === filter.confidence);
    if (filter?.approvalStatus) list = list.filter((f) => f.approvalStatus === filter.approvalStatus);
    if (filter?.search) {
      const q = filter.search.toLowerCase();
      list = list.filter(
        (f) =>
          f.title.toLowerCase().includes(q) ||
          f.evidence.toLowerCase().includes(q) ||
          (f.affectedFile || '').toLowerCase().includes(q) ||
          (f.affectedRoute || '').toLowerCase().includes(q)
      );
    }
    const order: Record<Severity, number> = { P0: 0, P1: 1, P2: 2, P3: 3, P4: 4 };
    return list.sort((a, b) => order[a.severity] - order[b.severity] || b.updatedAt.localeCompare(a.updatedAt));
  }

  public getFinding(id: string): Finding | undefined {
    return this.state.findings.find((f) => f.id === id);
  }

  public setApproval(id: string, approvalStatus: Finding['approvalStatus']): Finding | undefined {
    const f = this.getFinding(id);
    if (!f) return undefined;
    f.approvalStatus = approvalStatus;
    if (approvalStatus === 'APPROVED') {
      f.verificationStatus = 'APPROVED';
    } else if (approvalStatus === 'REJECTED') {
      f.verificationStatus = 'REJECTED';
    } else if (f.verificationStatus === 'APPROVED' || f.verificationStatus === 'REJECTED') {
      f.verificationStatus = 'OPEN';
    }
    f.updatedAt = new Date().toISOString();
    this.save();
    return f;
  }

  public batchApprove(ids: string[], approvalStatus: Finding['approvalStatus']): Finding[] {
    const updated: Finding[] = [];
    for (const id of ids) {
      const f = this.setApproval(id, approvalStatus);
      if (f) updated.push(f);
    }
    return updated;
  }

  public updateFindingStatus(id: string, status: FindingStatus, notes?: string): Finding | undefined {
    const f = this.getFinding(id);
    if (!f) return undefined;
    f.verificationStatus = status;
    if (notes) f.verificationNotes = redactSecrets(notes);
    f.updatedAt = new Date().toISOString();
    this.save();
    return f;
  }

  public addRun(run: AuditRun): void {
    const idx = this.state.runs.findIndex((r) => r.id === run.id);
    if (idx >= 0) this.state.runs[idx] = run;
    else this.state.runs.unshift(run);
    this.save();
  }

  public getRuns(): AuditRun[] {
    return this.state.runs;
  }

  public getLatestRun(): AuditRun | undefined {
    return this.state.runs[0];
  }

  public addRemediationBatch(batch: RemediationBatch): void {
    const idx = this.state.remediationBatches.findIndex((b) => b.id === batch.id);
    if (idx >= 0) this.state.remediationBatches[idx] = batch;
    else this.state.remediationBatches.unshift(batch);
    this.save();
  }

  public getRemediationBatches(): RemediationBatch[] {
    return this.state.remediationBatches;
  }

  public summarizeFindings(): AuditRun['summary'] {
    const bySeverity: Record<Severity, number> = { P0: 0, P1: 0, P2: 0, P3: 0, P4: 0 };
    const byCategory: Record<string, number> = {};
    const byStatus: Record<string, number> = {};
    for (const f of this.state.findings) {
      bySeverity[f.severity] = (bySeverity[f.severity] || 0) + 1;
      byCategory[f.category] = (byCategory[f.category] || 0) + 1;
      byStatus[f.verificationStatus] = (byStatus[f.verificationStatus] || 0) + 1;
    }
    return { total: this.state.findings.length, bySeverity, byCategory, byStatus };
  }
}
