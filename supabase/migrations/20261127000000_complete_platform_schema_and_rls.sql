-- Prayas Prep: Complete Schema & Role-Based RLS Migration (Idempotent)
-- Final role model: SUPER_ADMIN, SCHOOL_ADMIN, STUDENT

-- 1. Ensure school metadata columns exist
ALTER TABLE IF EXISTS public.schools
  ADD COLUMN IF NOT EXISTS code TEXT,
  ADD COLUMN IF NOT EXISTS city TEXT,
  ADD COLUMN IF NOT EXISTS state TEXT,
  ADD COLUMN IF NOT EXISTS contact_email TEXT,
  ADD COLUMN IF NOT EXISTS contact_phone TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_schools_code_unique
  ON public.schools(code)
  WHERE code IS NOT NULL;

-- 2. Support shared Master Bank (school_id IS NULL) vs school-specific questions
ALTER TABLE IF EXISTS public.questions
  ADD COLUMN IF NOT EXISTS school_id UUID REFERENCES public.schools(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_questions_school_id
  ON public.questions(school_id);

-- 3. Support school-owned tests vs platform tests
ALTER TABLE IF EXISTS public.tests
  ADD COLUMN IF NOT EXISTS school_id UUID REFERENCES public.schools(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS description TEXT;

CREATE INDEX IF NOT EXISTS idx_tests_school_id
  ON public.tests(school_id);

-- 4. Ensure attempts supports topic-based self-paced practice
ALTER TABLE IF EXISTS public.attempts
  ADD COLUMN IF NOT EXISTS topic_id UUID REFERENCES public.topics(id) ON DELETE SET NULL;

-- 5. Test <-> Question mapping
CREATE TABLE IF NOT EXISTS public.test_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id UUID NOT NULL REFERENCES public.tests(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  question_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (test_id, question_id)
);

CREATE INDEX IF NOT EXISTS idx_test_questions_test_id
  ON public.test_questions(test_id);

-- 6. School Test Assignments (class & section scoping)
CREATE TABLE IF NOT EXISTS public.test_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id UUID NOT NULL REFERENCES public.tests(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_name TEXT NOT NULL,
  section TEXT NOT NULL DEFAULT 'ALL',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (test_id, school_id, class_name, section)
);

CREATE INDEX IF NOT EXISTS idx_test_assignments_school_class
  ON public.test_assignments(school_id, class_name, section);

-- 7. Helper functions for RLS (SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.has_platform_role(p_role TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = auth.uid()
      AND r.name = p_role
  );
$$;

CREATE OR REPLACE FUNCTION public.current_school_admin_school_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT sm.school_id
  FROM public.school_memberships sm
  WHERE sm.user_id = auth.uid()
    AND sm.membership_role = 'SCHOOL_ADMIN'
    AND sm.status = 'ACTIVE'
  LIMIT 1;
$$;

-- 8. Enable RLS on new and core tables
ALTER TABLE public.test_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tests ENABLE ROW LEVEL SECURITY;

-- Questions RLS:
-- SUPER_ADMIN: full access
-- SCHOOL_ADMIN: read published master questions OR manage own school's questions
-- STUDENT: read active published questions
DROP POLICY IF EXISTS questions_select_policy ON public.questions;
CREATE POLICY questions_select_policy ON public.questions
  FOR SELECT
  USING (
    public.has_platform_role('SUPER_ADMIN')
    OR (
      public.has_platform_role('SCHOOL_ADMIN')
      AND (
        (school_id IS NULL AND status = 'PUBLISHED' AND is_active = true)
        OR school_id = public.current_school_admin_school_id()
      )
    )
    OR (
      public.has_platform_role('STUDENT')
      AND is_active = true
      AND (
        school_id IS NULL
        OR school_id IN (
          SELECT ss.school_id
          FROM public.school_students ss
          WHERE ss.linked_user_id = auth.uid()
            AND ss.status = 'ACTIVE'
        )
      )
    )
  );

DROP POLICY IF EXISTS questions_write_policy ON public.questions;
CREATE POLICY questions_write_policy ON public.questions
  FOR ALL
  USING (
    public.has_platform_role('SUPER_ADMIN')
    OR (
      public.has_platform_role('SCHOOL_ADMIN')
      AND school_id = public.current_school_admin_school_id()
    )
  )
  WITH CHECK (
    public.has_platform_role('SUPER_ADMIN')
    OR (
      public.has_platform_role('SCHOOL_ADMIN')
      AND school_id = public.current_school_admin_school_id()
    )
  );

-- Tests RLS:
DROP POLICY IF EXISTS tests_select_policy ON public.tests;
CREATE POLICY tests_select_policy ON public.tests
  FOR SELECT
  USING (
    public.has_platform_role('SUPER_ADMIN')
    OR (
      public.has_platform_role('SCHOOL_ADMIN')
      AND school_id = public.current_school_admin_school_id()
    )
    OR (
      public.has_platform_role('STUDENT')
      AND is_active = true
      AND (
        school_id IS NULL
        OR school_id IN (
          SELECT ss.school_id
          FROM public.school_students ss
          WHERE ss.linked_user_id = auth.uid()
            AND ss.status = 'ACTIVE'
        )
      )
    )
  );

DROP POLICY IF EXISTS tests_write_policy ON public.tests;
CREATE POLICY tests_write_policy ON public.tests
  FOR ALL
  USING (
    public.has_platform_role('SUPER_ADMIN')
    OR (
      public.has_platform_role('SCHOOL_ADMIN')
      AND school_id = public.current_school_admin_school_id()
    )
  )
  WITH CHECK (
    public.has_platform_role('SUPER_ADMIN')
    OR (
      public.has_platform_role('SCHOOL_ADMIN')
      AND school_id = public.current_school_admin_school_id()
    )
  );

-- Test Questions RLS:
DROP POLICY IF EXISTS test_questions_select_policy ON public.test_questions;
CREATE POLICY test_questions_select_policy ON public.test_questions
  FOR SELECT
  USING (
    public.has_platform_role('SUPER_ADMIN')
    OR EXISTS (
      SELECT 1 FROM public.tests t
      WHERE t.id = test_questions.test_id
        AND (
          t.school_id = public.current_school_admin_school_id()
          OR (t.is_active = true AND public.has_platform_role('STUDENT'))
        )
    )
  );

DROP POLICY IF EXISTS test_questions_write_policy ON public.test_questions;
CREATE POLICY test_questions_write_policy ON public.test_questions
  FOR ALL
  USING (
    public.has_platform_role('SUPER_ADMIN')
    OR EXISTS (
      SELECT 1 FROM public.tests t
      WHERE t.id = test_questions.test_id
        AND t.school_id = public.current_school_admin_school_id()
    )
  );

-- Test Assignments RLS:
DROP POLICY IF EXISTS test_assignments_select_policy ON public.test_assignments;
CREATE POLICY test_assignments_select_policy ON public.test_assignments
  FOR SELECT
  USING (
    public.has_platform_role('SUPER_ADMIN')
    OR (
      public.has_platform_role('SCHOOL_ADMIN')
      AND school_id = public.current_school_admin_school_id()
    )
    OR (
      public.has_platform_role('STUDENT')
      AND school_id IN (
        SELECT ss.school_id
        FROM public.school_students ss
        WHERE ss.linked_user_id = auth.uid()
          AND ss.status = 'ACTIVE'
      )
    )
  );

DROP POLICY IF EXISTS test_assignments_write_policy ON public.test_assignments;
CREATE POLICY test_assignments_write_policy ON public.test_assignments
  FOR ALL
  USING (
    public.has_platform_role('SUPER_ADMIN')
    OR (
      public.has_platform_role('SCHOOL_ADMIN')
      AND school_id = public.current_school_admin_school_id()
    )
  )
  WITH CHECK (
    public.has_platform_role('SUPER_ADMIN')
    OR (
      public.has_platform_role('SCHOOL_ADMIN')
      AND school_id = public.current_school_admin_school_id()
    )
  );

-- 9. Explicit table, sequence, and function privileges for Supabase Data API roles
GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.questions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tests TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.test_questions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.test_assignments TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_platform_role(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_school_admin_school_id() TO authenticated;

-- Refresh PostgREST schema cache so API sees new columns/tables immediately
NOTIFY pgrst, 'reload schema';
