# Test Results

## 1. Automated Engine & Controlled Demo App (`npm test --prefix audit-engine`)
- **Result**: **PASS** (`1/1` test file, `3/3` tests, `3.10s`)
  - Secret redaction (`JWT`, `API key`, `Bearer token`, literal `password`): **PASS**
  - Finding fingerprint deduplication & separation of distinct defects: **PASS**
  - Controlled demo app E2E audit (detects missing RLS, permissive write policy, `SECURITY DEFINER` missing `search_path`, `raw_user_meta_data->>'role'` escalation, `eval()`, missing HTTP headers, broken image, unlabeled button, `href="#"` placeholder link, 375px horizontal overflow, axe-core violations; applies `LOW`-risk approved patch, blocks `RESTRICTED` DB patch, verifies rollback): **PASS**

## 2. Production Builds & TypeScript Checks
- `npm run build --prefix client`: **PASS** (0 TS errors; emitted Vite warnings for `eval()` in `LessonDetailPage.tsx` and `1,627 kB` single chunk)
- `npm run build --prefix server`: **PASS** (0 TS errors)
- `npm run build --prefix audit-engine`: **PASS** (engine `tsc` + React dashboard Vite build in `895ms`, `175.47 kB` JS / `53.50 kB` gzip)

## 3. Real Target Audit (`run-mxyhi2fa-0169d5`)
- **CLI Execution**: **PASS** (`236` checks, `168` passed, `68` failed, `86` unique evidence-backed findings)
- **Report Exports Generated**:
  - `audit-engine/data/reports/audit-report.json`
  - `audit-engine/data/reports/audit-report.md`
  - `audit-engine/data/reports/audit-report.html`
  - `audit-engine/data/reports/audit-report.pdf`
- **Target Source Code Modified During Audit**: **None** (read-only audit strictly preserved)
