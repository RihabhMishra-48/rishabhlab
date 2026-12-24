# Database Inventory (Supabase / PostgreSQL)

- **SQL Files Analyzed**: `supabase_onboarding_migration.sql`, `supabase_schema.sql`, `supabase_security_hardening_migration.sql`
- **Edge Functions**: none

## Tables (17)

| Table | RLS Enabled | Policies | Source |
| :--- | :---: | :--- | :--- |
| `public.onboarding_records` | Yes | None | `supabase_onboarding_migration.sql:119` |
| `public.mentors` | Yes | SELECT: `Public read mentors`<br>UPDATE: `Mentors can update own profile` | `supabase_onboarding_migration.sql:144` |
| `public.profiles` | Yes | SELECT: `Users can view own profile`<br>UPDATE: `Users can update own profile`<br>INSERT: `Users can insert own profile`<br>SELECT: `Users can view own profile`<br>UPDATE: `Users can update own profile`<br>INSERT: `Users can insert own profile` | `supabase_schema.sql:14` |
| `public.roadmaps` | Yes | ALL: `Users can manage own roadmaps` | `supabase_schema.sql:87` |
| `public.roadmap_nodes` | Yes | ALL: `Users can manage own roadmap nodes`<br>ALL: `Users can manage own roadmap nodes` | `supabase_schema.sql:99` |
| `public.daily_missions` | Yes | ALL: `Users can manage own missions` | `supabase_schema.sql:117` |
| `public.mission_tasks` | Yes | ALL: `Users can manage own mission tasks`<br>ALL: `Users can manage own mission tasks` | `supabase_schema.sql:129` |
| `public.lessons` | Yes | SELECT: `Public read lessons` | `supabase_schema.sql:147` |
| `public.coding_problems` | Yes | SELECT: `Public read problems` | `supabase_schema.sql:165` |
| `public.submissions` | Yes | ALL: `Users can manage own submissions` | `supabase_schema.sql:183` |
| `public.projects` | Yes | SELECT: `Public read projects` | `supabase_schema.sql:200` |
| `public.student_projects` | Yes | ALL: `Users can manage own projects` | `supabase_schema.sql:214` |
| `public.hackathons` | Yes | SELECT: `Public catalog or owner hackathons read`<br>ALL: `Users can manage own hackathons`<br>SELECT: `Public catalog or owner hackathons read`<br>ALL: `Users can manage own hackathons` | `supabase_schema.sql:233` |
| `public.mentorship_requests` | Yes | SELECT: `Students and mentors view own requests`<br>INSERT: `Students can create own requests`<br>UPDATE: `Students and assigned mentors update requests`<br>SELECT: `Students and mentors view own requests`<br>INSERT: `Students can create own requests`<br>UPDATE: `Students and assigned mentors update requests` | `supabase_schema.sql:271` |
| `public.weekly_reviews` | Yes | ALL: `Users can manage own reviews` | `supabase_schema.sql:291` |
| `public.colleges` | Yes | SELECT: `Authenticated read colleges`<br>SELECT: `Authenticated read colleges` | `supabase_schema.sql:309` |
| `public.pricing_plans` | Yes | SELECT: `Public read pricing` | `supabase_schema.sql:324` |

## Database Functions (3)

| Function | SECURITY DEFINER | Sets search_path | Source |
| :--- | :---: | :---: | :--- |
| `public.handle_new_user()` | **Yes** | Yes | `supabase_onboarding_migration.sql:37` |
| `public.handle_new_user()` | **Yes** | Yes | `supabase_schema.sql:46` |
| `public.handle_new_user()` | **Yes** | Yes | `supabase_security_hardening_migration.sql:8` |
