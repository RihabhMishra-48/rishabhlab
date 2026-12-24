# Website Discovery Procedure
1. Read `package.json`, `vite.config.ts`, `tsconfig.json`, `vercel.json`, and `.env.example`.
2. Enumerate routes from React Router `<Route>` declarations and verify via Playwright crawl.
3. Map client pages, shared components, contexts, services, and server routes.
4. Parse `supabase_*.sql` migrations for tables, foreign keys, functions, triggers, and RLS policies.
5. Map external integrations (Supabase, PyCode, Gemini, Resend, Nodemailer, scrapers).
6. Output the 5 inventories in `docs/audit/`:
   - `APPLICATION_INVENTORY.md`
   - `ROUTE_INVENTORY.md`
   - `FEATURE_INVENTORY.md`
   - `DATABASE_INVENTORY.md`
   - `INTEGRATION_INVENTORY.md`
7. Never read or print actual secrets from `.env` files. Only record variable names.
