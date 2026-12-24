# Known Limitations & Untested Areas

1. **No Git repository initialized**: `/Users/aniket/CODE/rishabh/rishabhlab-main` does not contain a `.git` folder. Because of this:
   - Git history secret scanning cannot run.
   - Remediation engine falls back to full timestamped file backups under `audit-engine/data/backups/<batchId>/` instead of creating a Git branch (once `git init` is run, branch creation activates automatically).
2. **External CLI binaries not installed**: `semgrep`, `gitleaks`, `trivy`, `zap.sh`, `lighthouse`, `lhci`, and `supabase` CLI are not installed on this macOS host. Built-in deterministic engines + `Playwright` + `@axe-core/playwright` + `npm audit` ran in their place and are clearly labeled in reports.
3. **Live authenticated & cross-user Supabase testing**: No `.env` files or dedicated User A / User B staging accounts are present in this workspace. Therefore:
   - Authenticated routes (`/dashboard`, `/roadmap`, `/missions`, `/learn`, `/practice`, `/admin`, `/college`, `/mentor/sessions`) were verified for unauthenticated redirect protection rather than internal authenticated UI flows.
   - Live cross-user RLS verification (User A vs User B) and Storage bucket policy checks require staging credentials.
4. **Backend API live startup**: The target Express backend was not started against a live database during the read-only client preview crawl; API routes were inventoried statically from `server/src/routes/`.
5. **Parameterized routes**: Dynamic routes (e.g. `/learn/:track/:slug`, `/practice/:slug`, `/projects/:slug`, `/u/:username`) require real entity IDs/slugs and are reported as untested in automated direct crawl.
6. **Manual accessibility checks**: Automated axe-core checks do not replace manual screen-reader announcements, keyboard focus-trap audits inside modals, or color-contrast review over background images.
