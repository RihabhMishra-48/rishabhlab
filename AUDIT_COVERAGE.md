# Audit Coverage (`run-mxzypwms-b90ac3`)

- **Target Application**: Rishabh Labs (`http://127.0.0.1:4173` proxied to live Express server on `:5005`)
- **Total Checks Run**: `222` (**`219` passed**, `3` failed, `0` blocked — **`98.6%` pass rate**)
- **Routes Audited**: `14` concrete routes (protected `/onboarding`, `/dashboard`, `/roadmap` verified redirecting to `/login` when unauthenticated)
- **Untested / Parameterized Routes (4)**: `/u/:username`, `/learn/:track/:slug`, `/practice/:slug`, `/projects/:slug` (require live entity IDs/slugs)
- **Viewports Tested (7)**: `375x812`, `390x844`, `768x1024`, `1024x768`, `1280x800`, `1440x900`, `1920x1080`
- **Database Schema Audited**: `17` tables, `3` function definitions across `supabase_schema.sql`, `supabase_onboarding_migration.sql`, and `supabase_security_hardening_migration.sql`
- **Entry Bundle**: `219.4 kB` (`224.56 kB` raw / `55.49 kB` gzip) · CSS: `117.8 kB` (`120.62 kB` raw / `18.74 kB` gzip)
- **Live HTTP Auth Checks**: `GET /api/health` → `200`, `GET /api/admin/overview` (unauth) → **`401`**, `GET /api/college/overview` (unauth) → **`401`**, `GET /api/pycode/questions?limit=300` → **`200`**
- **Remaining Unique Findings**: **`3`** (`P0: 1`, `P1: 0`, `P2: 0`, `P3: 2`, `P4: 0`)
