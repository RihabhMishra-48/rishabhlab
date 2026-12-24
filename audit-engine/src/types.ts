export type Severity = 'P0' | 'P1' | 'P2' | 'P3' | 'P4';

export type Confidence = 'Confirmed' | 'Suspected' | 'Needs manual verification';

export type FindingCategory =
  | 'UI/UX'
  | 'Responsive'
  | 'Functional'
  | 'Auth & Authorization'
  | 'Supabase & Database'
  | 'Application Security'
  | 'Backend & API'
  | 'Performance'
  | 'Accessibility'
  | 'Code Quality & Dependencies'
  | 'SEO';

export type FindingStatus =
  | 'OPEN'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'FIXED'
  | 'VERIFIED'
  | 'FAILED_VERIFICATION'
  | 'REOPENED'
  | 'NEEDS_MANUAL_REVIEW';

export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'RESTRICTED';

export interface ProposedPatch {
  file: string;
  targetSnippet: string;
  replacementSnippet: string;
  diff: string;
  sideEffects: string;
  risk: RiskLevel;
  restrictedReason?: string;
  autoApplicable: boolean;
}

export interface ScreenshotRef {
  label: string;
  viewport: string;
  path: string;
  relativeUrl: string;
  kind: 'baseline' | 'after' | 'diff';
}

export interface Finding {
  id: string;
  fingerprint: string;
  category: FindingCategory;
  subcategory: string;
  title: string;
  severity: Severity;
  confidence: Confidence;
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
  approvalStatus: ApprovalStatus;
  verificationStatus: FindingStatus;
  verificationNotes?: string;
  occurrences: number;
  firstSeenRunId: string;
  lastSeenRunId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ToolStatus {
  name: string;
  command: string;
  installed: boolean;
  version?: string;
  purpose: string;
  status: 'executed' | 'available' | 'unavailable' | 'skipped' | 'failed';
  notes?: string;
}

export interface ProjectConfig {
  id: string;
  name: string;
  repoPath: string;
  repoUrl?: string;
  websiteUrl?: string;
  stagingUrl?: string;
  framework: string;
  clientDir?: string;
  serverDir?: string;
  testAccounts?: {
    label: string;
    role: string;
    emailEnvVar?: string;
    passwordEnvVar?: string;
  }[];
  viewports: { width: number; height: number; name: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface DiscoveryResult {
  discoveredAt: string;
  app: {
    name: string;
    reactVersion?: string;
    viteVersion?: string;
    typescriptVersion?: string;
    packageManager: string;
    hasClientServerSplit: boolean;
    hasGitRepo: boolean;
    clientDependencies: Record<string, string>;
    serverDependencies: Record<string, string>;
    envVarNames: string[];
    deploymentConfig: string[];
    stateManagement: string[];
    styling: string[];
  };
  routes: {
    path: string;
    component?: string;
    authRequired: boolean;
    roles?: string[];
    source: 'static' | 'live' | 'both';
    reachableStatus?: number;
    redirectedTo?: string;
  }[];
  features: {
    name: string;
    area: string;
    files: string[];
    apiEndpoints: string[];
    description: string;
  }[];
  database: {
    sqlFiles: string[];
    tables: {
      name: string;
      rlsEnabled: boolean;
      policies: { name: string; command: string; usingExpr?: string; checkExpr?: string }[];
      columns: string[];
      foreignKeys: string[];
      lineNumber: number;
      sourceFile: string;
    }[];
    functions: {
      name: string;
      securityDefiner: boolean;
      hasSearchPath: boolean;
      sourceFile: string;
      lineNumber: number;
    }[];
    edgeFunctions: string[];
  };
  integrations: {
    name: string;
    type: string;
    evidenceFiles: string[];
    envVars: string[];
  }[];
  apiEndpoints: {
    method: string;
    path: string;
    file: string;
    line: number;
    hasAuthMiddleware: boolean;
  }[];
}

export interface LiveProgressEvent {
  runId: string;
  timestamp: string;
  phase: string;
  specialist: string;
  route?: string;
  tool?: string;
  message: string;
  completedChecks: number;
  totalChecks: number;
  failedChecks: number;
  blockedChecks: number;
  status: 'running' | 'completed' | 'failed';
}

export interface VisualComparison {
  route: string;
  viewport: string;
  baselinePath: string;
  afterPath: string;
  diffPath: string;
  baselineUrl: string;
  afterUrl: string;
  diffUrl: string;
  diffPixels: number;
  totalPixels: number;
  diffPercentage: number;
  thresholdExceeded: boolean;
}

export interface AuditRun {
  id: string;
  projectId: string;
  targetUrl?: string;
  startedAt: string;
  finishedAt?: string;
  status: 'running' | 'completed' | 'failed';
  specialists: {
    name: string;
    status: 'completed' | 'partial' | 'skipped' | 'failed';
    findingsCount: number;
    checksRun: number;
    checksPassed: number;
    checksFailed: number;
    durationMs: number;
    untestedAreas: string[];
  }[];
  tools: ToolStatus[];
  discovery?: DiscoveryResult;
  routesAudited: string[];
  untestedRoutes: string[];
  visualComparisons: VisualComparison[];
  metrics: {
    totalChecks: number;
    passedChecks: number;
    failedChecks: number;
    blockedChecks: number;
    auditCoveragePct: number;
    bundleSizeKb?: number;
    cssSizeKb?: number;
    lighthouse?: Record<string, number>;
  };
  summary: {
    total: number;
    bySeverity: Record<Severity, number>;
    byCategory: Record<string, number>;
    byStatus: Record<string, number>;
  };
  log: string[];
}

export interface RemediationBatch {
  id: string;
  projectId: string;
  startedAt: string;
  finishedAt?: string;
  branchName?: string;
  backupDir: string;
  approvedFindingIds: string[];
  appliedFindingIds: string[];
  skippedRestrictedIds: string[];
  failedFindingIds: { id: string; reason: string }[];
  buildPassed?: boolean;
  typecheckPassed?: boolean;
  testsPassed?: boolean;
  securityCheckPassed?: boolean;
  status: 'running' | 'completed' | 'partial' | 'failed';
  reportPath?: string;
  log: string[];
}

export interface DatabaseState {
  version: string;
  projects: ProjectConfig[];
  findings: Finding[];
  runs: AuditRun[];
  remediationBatches: RemediationBatch[];
}

export const DEFAULT_VIEWPORTS: ProjectConfig['viewports'] = [
  { width: 375, height: 812, name: 'mobile-sm' },
  { width: 390, height: 844, name: 'mobile-lg' },
  { width: 768, height: 1024, name: 'tablet' },
  { width: 1024, height: 768, name: 'tablet-landscape' },
  { width: 1280, height: 800, name: 'laptop' },
  { width: 1440, height: 900, name: 'desktop' },
  { width: 1920, height: 1080, name: 'desktop-xl' },
];
