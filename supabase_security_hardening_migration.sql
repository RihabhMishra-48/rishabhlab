-- ============================================================================
-- RISHABH LABS — CONSOLIDATED SECURITY HARDENING MIGRATION
-- Review and execute on STAGING first, then production in Supabase SQL Editor.
-- Does NOT modify existing user rows or drop tables.
-- ============================================================================

-- 1. Harden handle_new_user() trigger (fixed search_path + strict role allowlist)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    assigned_role TEXT;
    assigned_status TEXT;
BEGIN
    assigned_role := CASE
        WHEN NEW.raw_user_meta_data->>'role' = 'mentor' THEN 'mentor'
        ELSE 'student'
    END;
    assigned_status := CASE
        WHEN assigned_role = 'mentor' THEN 'pending'
        ELSE 'approved'
    END;

    INSERT INTO public.profiles (id, email, full_name, role, avatar_url, verification_status, is_onboarded)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
        assigned_role,
        COALESCE(NEW.raw_user_meta_data->>'avatar_url', NEW.raw_user_meta_data->>'picture', NULL),
        assigned_status,
        FALSE
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$;

-- 2. Enable RLS on all previously unprotected tables
ALTER TABLE public.roadmap_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mission_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hackathons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentorship_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.colleges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentors ENABLE ROW LEVEL SECURITY;

-- 3. Tighten profiles policies & prevent self-role escalation
DROP POLICY IF EXISTS "Public read profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile" ON public.profiles
    FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles
    FOR UPDATE USING (auth.uid() = id)
    WITH CHECK (
        auth.uid() = id
        AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
        AND verification_status = (SELECT p.verification_status FROM public.profiles p WHERE p.id = auth.uid())
    );

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile" ON public.profiles
    FOR INSERT WITH CHECK (auth.uid() = id AND role IN ('student', 'mentor'));

-- Non-PII public view for /u/:username portfolio showcase
CREATE OR REPLACE VIEW public.public_profiles AS
SELECT id, full_name, avatar_url, college_name, degree, year_of_study, target_goal, field_of_interest, github_username, portfolio_url, skills_completed, total_points, streak_days, created_at
FROM public.profiles;
GRANT SELECT ON public.public_profiles TO anon, authenticated;

-- 4. Tighten mentors write policy
DROP POLICY IF EXISTS "Mentors can update own profile" ON public.mentors;
CREATE POLICY "Mentors can update own profile" ON public.mentors
    FOR UPDATE USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- 5. Ownership policies for roadmap_nodes, mission_tasks, hackathons, mentorship_requests, colleges
DROP POLICY IF EXISTS "Users can manage own roadmap nodes" ON public.roadmap_nodes;
CREATE POLICY "Users can manage own roadmap nodes" ON public.roadmap_nodes
    FOR ALL USING (EXISTS (SELECT 1 FROM public.roadmaps r WHERE r.id = roadmap_nodes.roadmap_id AND r.user_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM public.roadmaps r WHERE r.id = roadmap_nodes.roadmap_id AND r.user_id = auth.uid()));

DROP POLICY IF EXISTS "Users can manage own mission tasks" ON public.mission_tasks;
CREATE POLICY "Users can manage own mission tasks" ON public.mission_tasks
    FOR ALL USING (EXISTS (SELECT 1 FROM public.daily_missions m WHERE m.id = mission_tasks.mission_id AND m.user_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM public.daily_missions m WHERE m.id = mission_tasks.mission_id AND m.user_id = auth.uid()));

DROP POLICY IF EXISTS "Public catalog or owner hackathons read" ON public.hackathons;
CREATE POLICY "Public catalog or owner hackathons read" ON public.hackathons
    FOR SELECT USING (user_id IS NULL OR auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can manage own hackathons" ON public.hackathons;
CREATE POLICY "Users can manage own hackathons" ON public.hackathons
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Students and mentors view own requests" ON public.mentorship_requests;
CREATE POLICY "Students and mentors view own requests" ON public.mentorship_requests
    FOR SELECT USING (
        auth.uid() = student_id
        OR EXISTS (SELECT 1 FROM public.mentors m WHERE m.id = mentorship_requests.mentor_id AND m.user_id = auth.uid())
    );
DROP POLICY IF EXISTS "Students can create own requests" ON public.mentorship_requests;
CREATE POLICY "Students can create own requests" ON public.mentorship_requests
    FOR INSERT WITH CHECK (auth.uid() = student_id);
DROP POLICY IF EXISTS "Students and assigned mentors update requests" ON public.mentorship_requests;
CREATE POLICY "Students and assigned mentors update requests" ON public.mentorship_requests
    FOR UPDATE USING (
        auth.uid() = student_id
        OR EXISTS (SELECT 1 FROM public.mentors m WHERE m.id = mentorship_requests.mentor_id AND m.user_id = auth.uid())
    );

DROP POLICY IF EXISTS "Authenticated read colleges" ON public.colleges;
CREATE POLICY "Authenticated read colleges" ON public.colleges
    FOR SELECT USING (auth.role() = 'authenticated');
