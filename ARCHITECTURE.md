# Architecture — Autonomous Website Audit & Remediation Engine

## High-Level Design

```
rishabhlab-main/
├── client/                     # Target React 18 + Vite + TS + Tailwind frontend (read-only during audit)
├── server/                     # Target Express + TS + Supabase backend (read-only during audit)
├── .agents/skills/             # 27 verified Antigravity workspace skills (17 upstream + 10 project-specific)
├── docs/audit/                 # Generated discovery inventories (5 markdown files)
└── audit-engine/               # Standalone reusable audit & remediation platform
    ├── src/
    │   ├── types.ts            # Unified finding schema, statuses, patches, runs, batches
    │   ├── utils.ts            # Secret redactor, fingerprinting, Chromium finder, tool detector
    │   ├── store.ts            # Atomic persistent findings DB & deduplication
    │   ├── discovery.ts        # Static route, API, feature, DB, integration discovery
    │   ├── scanners/
    │   │   ├── supabaseAuditor.ts  # SQL/RLS, SECURITY DEFINER, role escalation, service_role check
    │   │   ├── securityScanner.ts  # Static XSS/eval/CORS, secret redaction, npm audit, passive headers
    │   │   └── browserAuditor.ts   # Playwright 7-viewport UI/UX, functional QA, axe-core, pixelmatch, perf, SEO
    │   ├── orchestrator.ts     # Coordinates discovery + specialist stages + SSE progress
    │   ├── remediator.ts       # Safe one-click approved remediation, backups, git branch, rollback
    │   ├── reporter.ts         # Exports HTML, JSON, Markdown, and PDF (Playwright print-to-PDF)
    │   ├── server.ts           # Express API + SSE live progress + serves React dashboard
    │   └── cli.ts              # CLI entrypoint: discover | audit | report | remediate
    ├── dashboard/              # React 18 + Vite + TS + Tailwind live Audit & Remediation Dashboard
    ├── tests/                  # Vitest suite incl. controlled demo app with intentional defects
    └── data/                   # Persistent findings-db.json, screenshots, backups, exported reports
```

## Safety & Design Preservation Guarantees
- **Read-only audit phase**: No target source file is modified during discovery or scanning.
- **Secret redaction**: All JWTs, API keys, Bearer tokens, and literal passwords are redacted before persisting or reporting.
- **Human-gated remediation**: Only `approvalStatus === 'APPROVED'` findings are processed. Restricted categories (database RLS policies, credentials, auth triggers, deployment config, major dependencies) are excluded from auto-application and require separate explicit approval.
- **Rollback & backups**: Full file backups are captured before every patch; a dedicated git branch is created when the repo is Git-initialized; no commits, pushes, or deploys are ever made automatically.
