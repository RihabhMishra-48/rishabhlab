# Supabase & PostgreSQL Security Checklist
1. Verify EVERY table in `public` schema has `ENABLE ROW LEVEL SECURITY`.
2. Flag policies using `USING (true)` or `WITH CHECK (true)` for INSERT/UPDATE/DELETE/ALL or sensitive SELECT tables (e.g. `profiles` with emails).
3. Inspect `SECURITY DEFINER` functions for missing `SET search_path = public, pg_temp`.
4. Inspect signup triggers (`handle_new_user`) for trusting client-supplied `raw_user_meta_data->>'role'`.
5. Check UPDATE policies on `profiles` to prevent self-escalation of `role` or `verification_status`.
6. Confirm `SUPABASE_SERVICE_ROLE_KEY` NEVER appears in client code, frontend bundles, or hardcoded source fallbacks.
7. Note that the Supabase publishable/anon key is public by design, unlike service-role credentials.
8. NEVER modify production database policies during audit.
