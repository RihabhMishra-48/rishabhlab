# Remediation History

## Complete Hardening & Remediation Summary (`86` → `3` findings)

### Cybersecurity & Auth (All Code Fixes Complete)
- Removed hardcoded Supabase `service_role` JWT fallback (`server/src/config/supabase.ts`).
- Removed hardcoded PyCode live API key fallback (`server/src/routes/pycodeRoutes.ts`).
- Removed hardcoded `JWT_SECRET` fallback and replaced with `crypto.randomBytes(48)` ephemeral runtime secret when unset (`server/src/middleware/auth.ts`).
- **Removed critical unsigned `jwt.decode()` auth bypass** (`server/src/middleware/auth.ts`).
- **Fixed critical unauthenticated session-exchange privilege escalation** (`server/src/routes/authRoutes.ts`) — now strictly requires a cryptographically verified JWT or Supabase token.
- Removed trusting client-editable `user_metadata.role` in `auth.ts` and `AuthContext.tsx`.
- Removed **all** hardcoded personal email `super_admin` bypasses across `ProtectedRoute.tsx`, `AuthContext.tsx`, `Sidebar.tsx`, `LoginPage.tsx`, `AdminDashboardPage.tsx`, and `authRoutes.ts`.
- Moved hardcoded admin credentials out of `runPlaywrightTests.ts` and `createAdmin.ts`.
- Protected **all 28 `/api/admin/*` routes** (`requireAuth, requireRole('super_admin', 'admin')` → verified **`401`** live).
- Protected **`GET /api/college/overview`** (`requireAuth, requireRole('college_admin', 'super_admin', 'admin')` → verified **`401`** live).
- Hardened **`GET /api/profile/public/:username`** against PostgREST filter injection and PII email leakage.
- Added lightweight per-IP rate limiting + input validation on `POST /api/onboarding/not-sure-assessment`.
- Fixed permissive Express CORS reflection with `credentials: true` (`server/src/index.ts`).
- Added HTTP security headers (`CSP`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `HSTS`) in `vercel.json`, Express middleware, and Vite preview config.
- Replaced `eval()` in `LessonDetailPage.tsx` with a pure recursive-descent arithmetic parser.
- Installed **`DOMPurify` `^3.5.2`** (+ override) and sanitized `PracticeQuestionsArena.tsx`.
- Hardened `supabase_schema.sql`, `supabase_onboarding_migration.sql`, and created consolidated **`supabase_security_hardening_migration.sql`** (RLS enabled on all 5 missing tables, `profiles` SELECT/UPDATE locked down + non-PII `public_profiles` view, `mentors` write policy locked to owner, `handle_new_user()` allowlisted + `SET search_path = public, pg_temp`).
- Removed hardcoded client Supabase anon key fallback (`client/src/services/supabase.ts`).

### Dependencies & Supply Chain
- Removed unused `mongodb-memory-server` (44 packages removed) and upgraded `mongoose` to `^9.13.6` → **`server/` `npm audit` = `0` vulnerabilities** (down from 10 / 4 critical).
- Ran safe `npm audit fix` + `dompurify` override in `client/` → down from `8` to `4` (only major breaking bumps `vite` 5→8 and `react-router-dom` 6→7 remain).

### UI, Accessibility, Responsive, Functional & Performance
- Split routes via `React.lazy()` + `Suspense` + `manualChunks` (`index.js` `1,627.43 kB` → **`224.56 kB`**, **`55.49 kB` gzip**).
- Eliminated mixed static/dynamic `supabase.ts` import warning across `ProfilePage.tsx`, `OnboardingPage.tsx`, and `api.ts`.
- Paginated `PracticeQuestionsArena.tsx` (25 rows/page → dropped DOM nodes from `8,120` → `<1,000`).
- Cleared **all** WCAG 2.1 AA `axe-core` violations (`button-name`, `color-contrast`, `label-content-name-mismatch`, skipped headings, missing `<h1>`).
- Cleared **all** mobile touch-target findings across `375x812` & `390x844` (`Footer`, `Navbar`, `FeaturesPage`, `AppLayout`, `CustomDropdown`, `MascotCompanion`, `PracticeQuestionsArena`).
- Removed duplicate `<CommandPalette>` mount in `AppLayout.tsx`.
- Connected Vite preview proxy to real Express backend (`200 OK` on `/api/pycode/questions?limit=300`, zero console errors).
