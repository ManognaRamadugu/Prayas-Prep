-- Student exam access: class defaults and individual overrides

CREATE TABLE IF NOT EXISTS public.school_class_exam_access (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_name TEXT NOT NULL,
  section TEXT NOT NULL DEFAULT 'ALL',
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT school_class_exam_access_unique
    UNIQUE (school_id, class_name, section, exam_id)
);

CREATE INDEX IF NOT EXISTS school_class_exam_access_lookup_idx
  ON public.school_class_exam_access (school_id, class_name, section);

CREATE TABLE IF NOT EXISTS public.school_student_exam_overrides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.school_students(id) ON DELETE CASCADE,
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  is_allowed BOOLEAN NOT NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT school_student_exam_override_unique
    UNIQUE (student_id, exam_id)
);

ALTER TABLE public.school_class_exam_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_student_exam_overrides ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "School admins manage class exam access"
  ON public.school_class_exam_access;

CREATE POLICY "School admins manage class exam access"
ON public.school_class_exam_access
FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.school_memberships sm
    WHERE sm.school_id = school_class_exam_access.school_id
      AND sm.user_id = (SELECT auth.uid())
      AND sm.membership_role = 'SCHOOL_ADMIN'
      AND sm.status = 'ACTIVE'
  )
  OR public.is_platform_admin()
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.school_memberships sm
    WHERE sm.school_id = school_class_exam_access.school_id
      AND sm.user_id = (SELECT auth.uid())
      AND sm.membership_role = 'SCHOOL_ADMIN'
      AND sm.status = 'ACTIVE'
  )
  OR public.is_platform_admin()
);

DROP POLICY IF EXISTS "Students view own class exam access"
  ON public.school_class_exam_access;

CREATE POLICY "Students view own class exam access"
ON public.school_class_exam_access
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.school_students ss
    WHERE ss.linked_user_id = (SELECT auth.uid())
      AND ss.school_id = school_class_exam_access.school_id
      AND ss.class_name = school_class_exam_access.class_name
      AND (
        school_class_exam_access.section = 'ALL'
        OR school_class_exam_access.section = ss.section
      )
  )
);

DROP POLICY IF EXISTS "School admins manage student exam overrides"
  ON public.school_student_exam_overrides;

CREATE POLICY "School admins manage student exam overrides"
ON public.school_student_exam_overrides
FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.school_students ss
    JOIN public.school_memberships sm ON sm.school_id = ss.school_id
    WHERE ss.id = school_student_exam_overrides.student_id
      AND sm.user_id = (SELECT auth.uid())
      AND sm.membership_role = 'SCHOOL_ADMIN'
      AND sm.status = 'ACTIVE'
  )
  OR public.is_platform_admin()
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.school_students ss
    JOIN public.school_memberships sm ON sm.school_id = ss.school_id
    WHERE ss.id = school_student_exam_overrides.student_id
      AND sm.user_id = (SELECT auth.uid())
      AND sm.membership_role = 'SCHOOL_ADMIN'
      AND sm.status = 'ACTIVE'
  )
  OR public.is_platform_admin()
);

DROP POLICY IF EXISTS "Students view own exam overrides"
  ON public.school_student_exam_overrides;

CREATE POLICY "Students view own exam overrides"
ON public.school_student_exam_overrides
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.school_students ss
    WHERE ss.id = school_student_exam_overrides.student_id
      AND ss.linked_user_id = (SELECT auth.uid())
  )
);

GRANT SELECT, INSERT, UPDATE, DELETE
ON public.school_class_exam_access,
   public.school_student_exam_overrides
TO authenticated;

GRANT ALL
ON public.school_class_exam_access,
   public.school_student_exam_overrides
TO service_role;
