import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  FileCode2,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Wrench,
  XCircle,
} from 'lucide-react';

interface ScreenshotRef {
  label: string;
  viewport: string;
  relativeUrl: string;
  kind: 'baseline' | 'after' | 'diff';
}

interface ProposedPatch {
  file: string;
  diff: string;
  sideEffects: string;
  risk: 'LOW' | 'MEDIUM' | 'HIGH' | 'RESTRICTED';
  restrictedReason?: string;
  autoApplicable: boolean;
}

interface Finding {
  id: string;
  category: string;
  subcategory: string;
  title: string;
  severity: 'P0' | 'P1' | 'P2' | 'P3' | 'P4';
  confidence: string;
  sourceTool: string;
  specialist: string;
  affectedRoute?: string;
  affectedFile?: string;
  lineNumber?: number;
  evidence: string;
  screenshots: ScreenshotRef[];
  reproductionInstructions: string;
  expectedBehavior: string;
  actualBehavior: string;
  rootCause: string;
  recommendedFix: string;
  regressionTest: string;
  proposedPatch?: ProposedPatch;
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  verificationStatus: string;
  verificationNotes?: string;
  occurrences: number;
}

interface ToolStatus {
  name: string;
  installed: boolean;
  version?: string;
  purpose: string;
  status: string;
  notes?: string;
}

interface VisualComparison {
  route: string;
  viewport: string;
  baselineUrl: string;
  afterUrl: string;
  diffUrl: string;
  diffPercentage: number;
  thresholdExceeded: boolean;
}

interface AuditRun {
  id: string;
  targetUrl?: string;
  startedAt: string;
  finishedAt?: string;
  status: string;
  routesAudited: string[];
  untestedRoutes: string[];
  visualComparisons: VisualComparison[];
  specialists: {
    name: string;
    status: string;
    findingsCount: number;
    checksRun: number;
    checksPassed: number;
    checksFailed: number;
    durationMs: number;
    untestedAreas: string[];
  }[];
  metrics: {
    totalChecks: number;
    passedChecks: number;
    failedChecks: number;
    blockedChecks: number;
    auditCoveragePct: number;
    bundleSizeKb?: number;
    cssSizeKb?: number;
  };
  tools: ToolStatus[];
}

interface RemediationBatch {
  id: string;
  startedAt: string;
  finishedAt?: string;
  branchName?: string;
  approvedFindingIds: string[];
  appliedFindingIds: string[];
  skippedRestrictedIds: string[];
  failedFindingIds: { id: string; reason: string }[];
  buildPassed?: boolean;
  status: string;
  log: string[];
}

interface EngineState {
  projects: {
    id: string;
    name: string;
    repoPath: string;
    repoUrl?: string;
    websiteUrl?: string;
    stagingUrl?: string;
    framework: string;
  }[];
  latestRun: AuditRun | null;
  findings: Finding[];
  summary: {
    total: number;
    bySeverity: Record<string, number>;
    byCategory: Record<string, number>;
    byStatus: Record<string, number>;
  };
  remediationBatches: RemediationBatch[];
  tools: ToolStatus[];
  auditRunning: boolean;
  lastProgress: {
    phase: string;
    specialist: string;
    route?: string;
    message: string;
    completedChecks: number;
    totalChecks: number;
    failedChecks: number;
    blockedChecks: number;
    status: string;
  } | null;
}

type TabId = 'overview' | 'setup' | 'uiux' | 'findings' | 'remediation' | 'verification';

const SEV_STYLE: Record<string, string> = {
  P0: 'bg-red-500/15 text-red-300 border-red-500/40',
  P1: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
  P2: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  P3: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  P4: 'bg-slate-500/15 text-slate-300 border-slate-500/40',
};

const RISK_STYLE: Record<string, string> = {
  LOW: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  MEDIUM: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  HIGH: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
  RESTRICTED: 'bg-red-500/15 text-red-300 border-red-500/40',
};

export default function App() {
  const [tab, setTab] = useState<TabId>('overview');
  const [state, setState] = useState<EngineState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [liveProgress, setLiveProgress] = useState<EngineState['lastProgress']>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Filters
  const [sevFilter, setSevFilter] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [routeFilter, setRouteFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [confFilter, setConfFilter] = useState('');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Setup form
  const [formName, setFormName] = useState('');
  const [formRepo, setFormRepo] = useState('');
  const [formUrl, setFormUrl] = useState('');
  const [formStaging, setFormStaging] = useState('');
  const [formFramework, setFormFramework] = useState('React + Vite + TypeScript + Supabase');

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: EngineState = await res.json();
      setState(data);
      if (data.lastProgress) setLiveProgress(data.lastProgress);
      if (data.projects[0] && !formRepo) {
        setFormName(data.projects[0].name);
        setFormRepo(data.projects[0].repoPath);
        setFormUrl(data.projects[0].websiteUrl || '');
        setFormStaging(data.projects[0].stagingUrl || '');
        setFormFramework(data.projects[0].framework);
      }
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Failed to connect to audit engine API');
    } finally {
      setLoading(false);
    }
  }, [formRepo]);

  useEffect(() => {
    fetchState();
    const es = new EventSource('/api/progress/stream');
    es.onmessage = (e) => {
      try {
        const ev = JSON.parse(e.data);
        setLiveProgress(ev);
        if (ev.status === 'completed' || ev.status === 'failed') {
          fetchState();
        }
      } catch {
        // ignore malformed event
      }
    };
    return () => es.close();
  }, [fetchState]);

  const categories = useMemo(
    () => Array.from(new Set((state?.findings || []).map((f) => f.category))).sort(),
    [state]
  );
  const routes = useMemo(
    () => Array.from(new Set((state?.findings || []).map((f) => f.affectedRoute).filter(Boolean) as string[])).sort(),
    [state]
  );

  const filteredFindings = useMemo(() => {
    return (state?.findings || []).filter((f) => {
      if (sevFilter && f.severity !== sevFilter) return false;
      if (catFilter && f.category !== catFilter) return false;
      if (routeFilter && f.affectedRoute !== routeFilter) return false;
      if (statusFilter && f.verificationStatus !== statusFilter) return false;
      if (confFilter && f.confidence !== confFilter) return false;
      if (search) {
        const q = search.toLowerCase();
        const hay = `${f.id} ${f.title} ${f.evidence} ${f.affectedFile || ''} ${f.affectedRoute || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state, sevFilter, catFilter, routeFilter, statusFilter, confFilter, search]);

  const approvedCount = (state?.findings || []).filter((f) => f.approvalStatus === 'APPROVED').length;
  const withPatches = (state?.findings || []).filter((f) => Boolean(f.proposedPatch));
  const uiScreenshots = (state?.findings || []).flatMap((f) =>
    f.screenshots.map((s) => ({ ...s, finding: f }))
  );

  const setApproval = async (id: string, approvalStatus: Finding['approvalStatus']) => {
    const res = await fetch(`/api/findings/${id}/approval`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalStatus }),
    });
    if (res.ok) {
      setActionMsg(`Updated ${id} -> ${approvalStatus}`);
      fetchState();
    }
  };

  const batchApprove = async (ids: string[], approvalStatus: Finding['approvalStatus']) => {
    if (!ids.length) return;
    const res = await fetch('/api/findings/batch-approval', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids, approvalStatus }),
    });
    if (res.ok) {
      setActionMsg(`Batch updated ${ids.length} finding(s) -> ${approvalStatus}`);
      setSelectedIds([]);
      fetchState();
    }
  };

  const handleSaveProjectAndAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionMsg(null);
    const pRes = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: formName || 'Target App',
        repoPath: formRepo,
        websiteUrl: formUrl || undefined,
        stagingUrl: formStaging || undefined,
        framework: formFramework,
      }),
    });
    if (!pRes.ok) {
      setActionMsg('Failed to register project.');
      return;
    }
    const proj = await pRes.json();
    const aRes = await fetch('/api/audit/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: proj.id,
        targetUrl: formStaging || formUrl || undefined,
      }),
    });
    if (aRes.ok) {
      setActionMsg('Audit started! Live progress streaming below.');
      fetchState();
    } else {
      const errBody = await aRes.json().catch(() => ({}));
      setActionMsg(errBody.error || 'Could not start audit.');
    }
  };

  const handleFixAllApproved = async () => {
    setActionMsg('Executing approved remediation batch...');
    const res = await fetch('/api/remediate/apply-approved', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const batch: RemediationBatch = await res.json();
    setActionMsg(
      `Batch ${batch.id}: applied=${batch.appliedFindingIds.length}, restrictedSkipped=${batch.skippedRestrictedIds.length}, failed=${batch.failedFindingIds.length}`
    );
    fetchState();
  };

  const handleRollback = async (batchId: string) => {
    const res = await fetch(`/api/remediate/rollback/${batchId}`, { method: 'POST' });
    if (res.ok) {
      setActionMsg(`Rolled back batch ${batchId}.`);
      fetchState();
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-300 text-sm">
        Loading audit engine state...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-950/95 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <ShieldAlert className="w-6 h-6 text-indigo-400 shrink-0" />
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-semibold tracking-tight truncate">
                Autonomous Audit &amp; Remediation Engine
              </h1>
              <p className="text-xs text-slate-400 truncate">
                {state?.projects[0]?.name || 'No project registered'} · Evidence-backed · Real data only
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={fetchState}
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-700 hover:border-slate-500 text-slate-200 flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
            <button
              onClick={handleFixAllApproved}
              disabled={approvedCount === 0}
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white flex items-center gap-1.5 transition-colors"
            >
              <Wrench className="w-3.5 h-3.5" />
              FIX ALL APPROVED ({approvedCount})
            </button>
          </div>
        </div>
        <nav className="max-w-7xl mx-auto px-4 sm:px-6 flex gap-1 overflow-x-auto pb-2">
          {([
            ['overview', 'Overview', Activity],
            ['setup', 'Setup & Progress', Play],
            ['uiux', 'UI/UX & Screenshots', Eye],
            ['findings', `Findings (${state?.summary.total ?? 0})`, AlertTriangle],
            ['remediation', `Remediation (${withPatches.length})`, FileCode2],
            ['verification', 'Verification & Reports', CheckCircle2],
          ] as const).map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap flex items-center gap-1.5 border transition-colors ${
                tab === id
                  ? 'bg-indigo-500/15 border-indigo-500/50 text-indigo-200'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {label}
            </button>
          ))}
        </nav>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {error && (
          <div className="p-3 rounded-lg border border-red-500/40 bg-red-500/10 text-red-200 text-xs">
            API error: {error}
          </div>
        )}
        {actionMsg && (
          <div className="p-3 rounded-lg border border-indigo-500/40 bg-indigo-500/10 text-indigo-100 text-xs flex items-center justify-between gap-4">
            <span>{actionMsg}</span>
            <button onClick={() => setActionMsg(null)} className="text-indigo-300 hover:text-white">
              Dismiss
            </button>
          </div>
        )}

        {/* OVERVIEW */}
        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                ['Total Findings', state?.summary.total ?? 0, 'text-white'],
                ['P0 Critical', state?.summary.bySeverity.P0 ?? 0, 'text-red-400'],
                ['P1 High', state?.summary.bySeverity.P1 ?? 0, 'text-orange-400'],
                ['P2 Medium', state?.summary.bySeverity.P2 ?? 0, 'text-amber-400'],
                ['P3 Low', state?.summary.bySeverity.P3 ?? 0, 'text-sky-400'],
                ['Audit Coverage', `${state?.latestRun?.metrics.auditCoveragePct ?? 0}%`, 'text-emerald-400'],
              ].map(([label, val, color]) => (
                <div key={String(label)} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">{label}</div>
                  <div className={`text-2xl font-bold mt-1 ${color}`}>{val}</div>
                </div>
              ))}
            </div>

            {!state?.latestRun ? (
              <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/40 p-10 text-center space-y-3">
                <p className="text-sm text-slate-300">No audit run recorded yet.</p>
                <button
                  onClick={() => setTab('setup')}
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
                >
                  Register Project &amp; Run First Audit
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
                  <h2 className="text-sm font-semibold">Specialist Execution Summary</h2>
                  <div className="space-y-2">
                    {state.latestRun.specialists.map((s) => (
                      <div
                        key={s.name}
                        className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-slate-800 bg-slate-950/60 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-200 truncate">{s.name}</div>
                          <div className="text-slate-500">
                            {s.checksRun} checks · {s.checksFailed} failed · {s.durationMs}ms
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded border border-slate-700 text-slate-300 shrink-0">
                          {s.findingsCount} finding(s) · {s.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
                  <h2 className="text-sm font-semibold">Testing Engines &amp; Tools</h2>
                  <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                    {(state.latestRun.tools || state.tools).map((t) => (
                      <div
                        key={t.name}
                        className="flex items-start justify-between gap-3 p-2.5 rounded-lg border border-slate-800 bg-slate-950/60 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-200">{t.name}</div>
                          <div className="text-slate-500">{t.notes || t.purpose}</div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded border shrink-0 ${
                            t.status === 'executed'
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                              : t.installed
                              ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                              : 'bg-slate-800 border-slate-700 text-slate-400'
                          }`}
                        >
                          {t.installed ? `${t.status}${t.version ? ` (${t.version.slice(0, 12)})` : ''}` : 'unavailable'}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {state?.latestRun && (
              <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-2">
                <h2 className="text-sm font-semibold">Coverage &amp; Untested Areas</h2>
                <p className="text-xs text-slate-400">
                  Passed checks: <strong className="text-emerald-300">{state.latestRun.metrics.passedChecks}</strong> ·
                  Failed checks: <strong className="text-red-300">{state.latestRun.metrics.failedChecks}</strong> ·
                  Bundle JS: <strong className="text-slate-200">{state.latestRun.metrics.bundleSizeKb ?? '-'} kB</strong> ·
                  Routes audited: <strong className="text-slate-200">{state.latestRun.routesAudited.length}</strong>
                </p>
                {state.latestRun.untestedRoutes.length > 0 && (
                  <ul className="text-xs text-amber-300/90 list-disc pl-5 space-y-0.5">
                    {state.latestRun.untestedRoutes.slice(0, 12).map((u) => (
                      <li key={u}>{u}</li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </div>
        )}

        {/* SETUP & LIVE PROGRESS */}
        {tab === 'setup' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleSaveProjectAndAudit}
              className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-4"
            >
              <h2 className="text-sm font-semibold">Project Setup &amp; Start Complete Audit</h2>
              <label className="block space-y-1 text-xs">
                <span className="text-slate-400">Project Name</span>
                <input
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="text-slate-400">Local Repository Path</span>
                <input
                  value={formRepo}
                  onChange={(e) => setFormRepo(e.target.value)}
                  required
                  placeholder="/path/to/repo"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="text-slate-400">Website / Local Preview URL</span>
                <input
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                  placeholder="http://127.0.0.1:4173"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="text-slate-400">Staging URL (optional)</span>
                <input
                  value={formStaging}
                  onChange={(e) => setFormStaging(e.target.value)}
                  placeholder="https://staging.example.com"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="text-slate-400">Framework Stack</span>
                <input
                  value={formFramework}
                  onChange={(e) => setFormFramework(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
                />
              </label>
              <button
                type="submit"
                disabled={state?.auditRunning}
                className="w-full py-2.5 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white flex items-center justify-center gap-2 transition-colors"
              >
                <Play className="w-4 h-4" />
                {state?.auditRunning ? 'Audit Running...' : 'Start Complete Audit'}
              </button>
            </form>

            <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
              <h2 className="text-sm font-semibold">Live Audit Progress</h2>
              {liveProgress ? (
                <div className="space-y-3 text-xs">
                  <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
                    <div>
                      <span className="text-slate-400">Phase:</span> <strong>{liveProgress.phase}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Active Specialist:</span> {liveProgress.specialist}
                    </div>
                    <div>
                      <span className="text-slate-400">Current Route:</span> {liveProgress.route || '-'}
                    </div>
                    <div>
                      <span className="text-slate-400">Status:</span> {liveProgress.message}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                      <div className="text-lg font-bold text-emerald-400">{liveProgress.completedChecks}</div>
                      <div className="text-[11px] text-slate-400">Completed</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                      <div className="text-lg font-bold text-red-400">{liveProgress.failedChecks}</div>
                      <div className="text-[11px] text-slate-400">Failed</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                      <div className="text-lg font-bold text-amber-400">{liveProgress.blockedChecks}</div>
                      <div className="text-[11px] text-slate-400">Blocked</div>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400">No live progress event received yet.</p>
              )}
            </section>
          </div>
        )}

        {/* UI/UX & SCREENSHOTS */}
        {tab === 'uiux' && (
          <div className="space-y-6">
            {state?.latestRun?.visualComparisons && state.latestRun.visualComparisons.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-sm font-semibold">Before / After / Diff Comparisons</h2>
                <div className="grid grid-cols-1 gap-4">
                  {state.latestRun.visualComparisons.map((vc) => (
                    <div key={`${vc.route}-${vc.viewport}`} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
                      <div className="flex items-center justify-between text-xs">
                        <strong>{vc.route} ({vc.viewport})</strong>
                        <span className={vc.thresholdExceeded ? 'text-amber-300' : 'text-emerald-300'}>
                          Diff: {vc.diffPercentage}%
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        {[['Baseline', vc.baselineUrl], ['After', vc.afterUrl], ['Pixel Diff', vc.diffUrl]].map(([lbl, src]) => (
                          <div key={lbl} className="space-y-1">
                            <div className="text-[11px] text-slate-400">{lbl}</div>
                            <img src={src} alt={`${lbl} ${vc.route}`} className="w-full rounded border border-slate-800 bg-slate-950" />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="space-y-3">
              <h2 className="text-sm font-semibold">Captured Evidence Screenshots ({uiScreenshots.length})</h2>
              {uiScreenshots.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-700 p-8 text-center text-xs text-slate-400">
                  No browser screenshots captured yet. Run a live audit against a running URL to collect evidence.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {uiScreenshots.slice(0, 18).map((s, idx) => (
                    <figure
                      key={`${s.relativeUrl}-${idx}`}
                      className="rounded-xl border border-slate-800 bg-slate-900/60 overflow-hidden"
                    >
                      <div className="aspect-video bg-slate-950 overflow-hidden border-b border-slate-800">
                        <img src={s.relativeUrl} alt={s.label} className="w-full h-full object-cover object-top" />
                      </div>
                      <figcaption className="p-3 space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${SEV_STYLE[s.finding.severity]}`}>
                            {s.finding.severity}
                          </span>
                          <span className="text-slate-400">{s.viewport}</span>
                        </div>
                        <div className="font-medium text-slate-200 line-clamp-2">{s.finding.title}</div>
                      </figcaption>
                    </figure>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* FINDINGS */}
        {tab === 'findings' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 grid grid-cols-2 md:grid-cols-6 gap-2 text-xs">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, file, evidence..."
                className="col-span-2 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700"
              />
              <select value={sevFilter} onChange={(e) => setSevFilter(e.target.value)} className="px-2 py-2 rounded-lg bg-slate-950 border border-slate-700">
                <option value="">All Severities</option>
                {['P0', 'P1', 'P2', 'P3', 'P4'].map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="px-2 py-2 rounded-lg bg-slate-950 border border-slate-700">
                <option value="">All Categories</option>
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select value={routeFilter} onChange={(e) => setRouteFilter(e.target.value)} className="px-2 py-2 rounded-lg bg-slate-950 border border-slate-700">
                <option value="">All Routes</option>
                {routes.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
              <select value={confFilter} onChange={(e) => setConfFilter(e.target.value)} className="px-2 py-2 rounded-lg bg-slate-950 border border-slate-700">
                <option value="">All Confidence</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Suspected">Suspected</option>
                <option value="Needs manual verification">Needs manual verification</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700">
                  <option value="">All Statuses</option>
                  {['OPEN', 'APPROVED', 'REJECTED', 'FIXED', 'VERIFIED', 'FAILED_VERIFICATION', 'REOPENED', 'NEEDS_MANUAL_REVIEW'].map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
                <span className="text-slate-400">Showing {filteredFindings.length} finding(s)</span>
              </div>
              {selectedIds.length > 0 && (
                <div className="flex items-center gap-2">
                  <button onClick={() => batchApprove(selectedIds, 'APPROVED')} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white">
                    Approve Selected ({selectedIds.length})
                  </button>
                  <button onClick={() => batchApprove(selectedIds, 'REJECTED')} className="px-3 py-1.5 rounded-lg bg-red-600/80 text-white">
                    Reject Selected
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-3">
              {filteredFindings.map((f) => (
                <article key={f.id} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(f.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, f.id] : prev.filter((x) => x !== f.id)
                          )
                        }
                        className="mt-1"
                      />
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-1.5 py-0.5 rounded border font-semibold ${SEV_STYLE[f.severity]}`}>{f.severity}</span>
                          <span className="font-semibold text-sm text-slate-100">{f.title}</span>
                        </div>
                        <div className="text-slate-400 flex flex-wrap gap-x-3 gap-y-0.5">
                          <span>{f.id}</span>
                          <span>{f.category}</span>
                          <span>{f.confidence}</span>
                          <span className="text-indigo-300">{f.verificationStatus}</span>
                          {f.affectedRoute && <code>{f.affectedRoute}</code>}
                          {f.affectedFile && <code>{f.affectedFile}{f.lineNumber ? `:${f.lineNumber}` : ''}</code>}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => setApproval(f.id, 'APPROVED')}
                        className={`px-2.5 py-1 rounded border transition-colors ${
                          f.approvalStatus === 'APPROVED'
                            ? 'bg-emerald-600 border-emerald-500 text-white'
                            : 'border-slate-700 hover:border-emerald-500 text-slate-300'
                        }`}
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => setApproval(f.id, 'REJECTED')}
                        className={`px-2.5 py-1 rounded border transition-colors ${
                          f.approvalStatus === 'REJECTED'
                            ? 'bg-red-600 border-red-500 text-white'
                            : 'border-slate-700 hover:border-red-500 text-slate-300'
                        }`}
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                  <p className="text-slate-300"><strong>Evidence:</strong> {f.evidence}</p>
                  <p className="text-slate-400"><strong>Root cause:</strong> {f.rootCause}</p>
                  <p className="text-slate-400"><strong>Recommended fix:</strong> {f.recommendedFix}</p>
                </article>
              ))}
            </div>
          </div>
        )}

        {/* REMEDIATION */}
        {tab === 'remediation' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-300">
                <strong>{withPatches.length}</strong> finding(s) have proposed patches ·{' '}
                <strong className="text-emerald-300">{approvedCount}</strong> approved for batch remediation.
                Restricted categories (DB policies, credentials, auth triggers) are never auto-applied.
              </div>
              <button
                onClick={handleFixAllApproved}
                disabled={approvedCount === 0}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white transition-colors"
              >
                FIX ALL APPROVED ISSUES ({approvedCount})
              </button>
            </div>
            {withPatches.map((f) => (
              <div key={f.id} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`px-1.5 py-0.5 rounded border font-semibold ${RISK_STYLE[f.proposedPatch!.risk]}`}>
                      {f.proposedPatch!.risk}
                    </span>
                    <strong className="text-sm">{f.title}</strong>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400">Approval: {f.approvalStatus}</span>
                    <button onClick={() => setApproval(f.id, 'APPROVED')} className="px-2.5 py-1 rounded border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/15">
                      Approve
                    </button>
                    <button onClick={() => setApproval(f.id, 'REJECTED')} className="px-2.5 py-1 rounded border border-red-500/40 text-red-300 hover:bg-red-500/15">
                      Reject
                    </button>
                  </div>
                </div>
                {f.proposedPatch!.restrictedReason && (
                  <div className="p-2.5 rounded border border-amber-500/40 bg-amber-500/10 text-amber-200">
                    Protected category: {f.proposedPatch!.restrictedReason}
                  </div>
                )}
                <pre className="p-3 rounded-lg bg-slate-950 border border-slate-800 overflow-x-auto text-[11px] text-slate-200">
                  {f.proposedPatch!.diff}
                </pre>
                <div className="text-slate-400">
                  <strong>Side effects:</strong> {f.proposedPatch!.sideEffects} · <strong>Regression test:</strong> {f.regressionTest}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* VERIFICATION & REPORTS */}
        {tab === 'verification' && (
          <div className="space-y-6">
            <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
              <h2 className="text-sm font-semibold">Export Evidence-Backed Reports</h2>
              <div className="flex flex-wrap gap-2">
                {['html', 'json', 'md', 'pdf'].map((fmt) => (
                  <a
                    key={fmt}
                    href={`/api/reports/export?format=${fmt}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-700 hover:border-indigo-500 text-slate-200 flex items-center gap-1.5 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" /> Export {fmt.toUpperCase()}
                  </a>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
              <h2 className="text-sm font-semibold">Verification Status Breakdown</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                {Object.entries(state?.summary.byStatus || {}).map(([st, cnt]) => (
                  <div key={st} className="p-3 rounded-lg bg-slate-950 border border-slate-800">
                    <div className="text-slate-400">{st}</div>
                    <div className="text-xl font-bold mt-1">{cnt}</div>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
              <h2 className="text-sm font-semibold">Remediation Batch History</h2>
              {(!state?.remediationBatches || state.remediationBatches.length === 0) ? (
                <p className="text-xs text-slate-400">No remediation batches executed yet.</p>
              ) : (
                <div className="space-y-3">
                  {state.remediationBatches.map((b) => (
                    <div key={b.id} className="p-4 rounded-lg bg-slate-950 border border-slate-800 space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {b.buildPassed ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <XCircle className="w-4 h-4 text-amber-400" />}
                          <strong>{b.id}</strong>
                          <span className="text-slate-400">({b.status})</span>
                        </div>
                        {b.appliedFindingIds.length > 0 && (
                          <button
                            onClick={() => handleRollback(b.id)}
                            className="px-2.5 py-1 rounded border border-slate-700 hover:border-amber-500 text-slate-200 flex items-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" /> Rollback
                          </button>
                        )}
                      </div>
                      <div className="text-slate-400">
                        Applied: {b.appliedFindingIds.length} · Restricted skipped: {b.skippedRestrictedIds.length} · Failed: {b.failedFindingIds.length}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
