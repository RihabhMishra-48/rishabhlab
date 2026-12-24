# Autonomous Website Audit & Remediation Report

- **Generated**: 2026-12-23T10:01:57.103Z
- **Latest Run ID**: `run-mxzypwms-b90ac3`
- **Target URL**: http://127.0.0.1:4173
- **Audit Coverage**: 47%
- **Routes Audited**: 14
- **Total Unique Findings**: **3** (P0: 1, P1: 0, P2: 0, P3: 2, P4: 0)

## Executive Summary

> This report contains evidence-backed findings captured from automated static analysis, SQL/RLS auditing, Playwright browser automation, axe-core accessibility scans, and npm audit. Secrets and credentials are automatically redacted. No claim of complete security or zero defects is made.

## Findings by Category

| Category | Count |
| :--- | ---: |
| Application Security | 1 |
| Code Quality & Dependencies | 2 |

## Tool Execution Inventory

| Tool | Installed | Status | Version / Notes |
| :--- | :---: | :---: | :--- |
| Playwright | Yes | executed | 1.66.1 |
| axe-core | Yes | executed | 4.14.1 |
| pixelmatch | Yes | executed | 6.0.0 |
| Vitest | Yes | available | 2.1.9 |
| npm audit | Yes | executed | 11.17.0 |
| Lighthouse | No | unavailable | Not installed on host; built-in deterministic fallback checks will run where applicable. |
| Lighthouse CI | No | unavailable | Not installed on host; built-in deterministic fallback checks will run where applicable. |
| Semgrep | No | unavailable | Not installed on host; built-in deterministic fallback checks will run where applicable. |
| Gitleaks | No | unavailable | Not installed on host; built-in deterministic fallback checks will run where applicable. |
| Trivy | No | unavailable | Not installed on host; built-in deterministic fallback checks will run where applicable. |
| OWASP ZAP | No | unavailable | Not installed on host; built-in deterministic fallback checks will run where applicable. |
| Supabase CLI | No | unavailable | Static SQL/RLS analyzer executed; Supabase CLI not installed locally. |

## Detailed Findings (3)

### [P0] FND-mxzypxx8-55ca86 — npm audit found 4 vulnerable package(s) in client/ (1 critical, 1 high, 2 moderate)
- **Category**: Code Quality & Dependencies / Dependency Vulnerabilities
- **Confidence**: Confirmed | **Status**: `OPEN` | **Approval**: `PENDING`
- **Specialist**: AGENT 4: SECURITY AUDITOR | **Tool**: `npm-audit`
- **File**: `client/package.json`
- **Evidence**: npm audit --json in client/ reported: critical=1, high=1, moderate=2, low=0. Sample packages: esbuild, react-router, react-router-dom, vite.
- **Root Cause**: Outdated transitive or direct npm packages.
- **Recommended Fix**: Review `npm audit --prefix client` and upgrade affected packages carefully (major upgrades require explicit human approval).
- **Regression Test**: Re-run `npm audit --prefix client --omit=dev` and verify critical/high count is 0.

### [P3] FND-mxzypxx8-f970a7 — dangerouslySetInnerHTML used in PracticeQuestionsArena.tsx
- **Category**: Application Security / Cross-Site Scripting (XSS)
- **Confidence**: Needs manual verification | **Status**: `NEEDS_MANUAL_REVIEW` | **Approval**: `PENDING`
- **Specialist**: AGENT 4: SECURITY AUDITOR | **Tool**: `builtin-static-security-scanner`
- **File**: `client/src/components/pycode/PracticeQuestionsArena.tsx:143`
- **Evidence**: Line 143: dangerouslySetInnerHTML={{ __html: cleanPyCodeHtml(question.description) }} (sanitizer detected in file: true)
- **Root Cause**: Rich content rendered via dangerouslySetInnerHTML instead of structured React nodes.
- **Recommended Fix**: Sanitize input with DOMPurify before rendering or replace with a safe React markdown component.
- **Regression Test**: Pass an HTML payload containing <img src=x onerror=alert(1)> and assert script never executes.

### [P3] FND-mxzypxx8-89d364 — Legacy MongoDB/Mongoose dependencies still listed in server/package.json
- **Category**: Code Quality & Dependencies / Dependency Hygiene
- **Confidence**: Confirmed | **Status**: `OPEN` | **Approval**: `PENDING`
- **Specialist**: AGENT 8: ARCHITECTURE AUDITOR | **Tool**: `builtin-static-security-scanner`
- **File**: `server/package.json`
- **Evidence**: server/package.json includes mongoose (^9.13.6) and mongodb-memory-server (none) despite migrating to Supabase PostgreSQL.
- **Root Cause**: Post-migration cleanup was not completed.
- **Recommended Fix**: Confirm zero active runtime references to mongoose, then uninstall mongoose & mongodb-memory-server (dependency change requires review).
- **Regression Test**: Run `npm run build --prefix server` and verify /api/health passes without MongoDB packages.

## Remediation History (0)

No remediation batches executed yet.

## Untested Areas & Remaining Risks
- Live cross-user RLS verification (User A vs User B) requires dedicated staging test accounts & live Supabase credentials.
- Supabase CLI `db lint` unavailable locally because `supabase` CLI is not installed on host.
- Storage bucket policies require live Supabase project API inspection.
- Semgrep CLI is not installed on host; built-in static security scanner & npm audit ran instead.
- Gitleaks CLI is not installed on host; built-in static security scanner & npm audit ran instead.
- Trivy CLI is not installed on host; built-in static security scanner & npm audit ran instead.
- OWASP ZAP is not installed on host; built-in static security scanner & npm audit ran instead.
- /u/:username (parameterized route requires real entity ID)
- /learn/:track/:slug (parameterized route requires real entity ID)
- /practice/:slug (parameterized route requires real entity ID)
- /projects/:slug (parameterized route requires real entity ID)