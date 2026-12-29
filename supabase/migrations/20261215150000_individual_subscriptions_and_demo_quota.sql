-- Prayas Prep: Individual Learner Subscriptions, 3x15 Demo Test Quota & Free Dev Account (Idempotent)
-- School-linked students remain completely governed by school_subscriptions and school rules.

-- 1. Add individual subscription & demo quota columns to student_profiles
ALTER TABLE IF EXISTS public.student_profiles
  ADD COLUMN IF NOT EXISTS demo_tests_used INTEGER NOT NULL DEFAULT 0 CHECK (demo_tests_used >= 0),
  ADD COLUMN IF NOT EXISTS demo_tests_limit INTEGER NOT NULL DEFAULT 3 CHECK (demo_tests_limit >= 0),
  ADD COLUMN IF NOT EXISTS is_free_dev_account BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS subscription_status TEXT NOT NULL DEFAULT 'DEMO_ONLY' CHECK (
    subscription_status IN ('DEMO_ONLY', 'PENDING_PAYMENT', 'ACTIVE', 'EXPIRED')
  ),
  ADD COLUMN IF NOT EXISTS subscription_plan_code TEXT,
  ADD COLUMN IF NOT EXISTS subscription_starts_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS subscription_ends_at TIMESTAMPTZ;

-- 2. Configurable Individual Subscription Plans
CREATE TABLE IF NOT EXISTS public.individual_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  duration_days INTEGER NOT NULL DEFAULT 30 CHECK (duration_days >= 1),
  price_inr NUMERIC(10, 2),
  badge_text TEXT,
  features TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Seed starter individual plans
INSERT INTO public.individual_plans (
  code, name, description, duration_days, price_inr, badge_text, features, sort_order
)
VALUES
  (
    'INDIVIDUAL_MONTHLY',
    'Monthly Prep Pass',
    'Full access to syllabus, unlimited self-practice, mock tests, analytics, and badges for 30 days.',
    30,
    NULL,
    'Flexible',
    ARRAY[
      'Full subject, chapter & topic syllabus access',
      'Unlimited topic, chapter, subject & mix self-practice',
      'All timed platform mock & chapter tests',
      'Performance analytics & consistency badges'
    ],
    1
  ),
  (
    'INDIVIDUAL_ANNUAL',
    'Annual Exam Pass',
    'Complete 12-month exam preparation across all chapters, mock tests, and analytics.',
    365,
    NULL,
    'Most Popular',
    ARRAY[
      'Everything in Monthly Prep Pass for 365 days',
      'All upcoming mock test series included',
      'Full 16-week consistency badge progression',
      'Priority access to new question bank updates'
    ],
    2
  ),
  (
    'PRO_B2C',
    'All-Access Pro',
    'Extended multi-exam access with all mock test packs for serious aspirants.',
    365,
    NULL,
    'Complete Prep',
    ARRAY[
      'Unlimited practice & mock tests for 365 days',
      'Switch exams & grades anytime',
      'Detailed solution review & accuracy insights',
      'Full badge & milestone tracking'
    ],
    3
  )
ON CONFLICT (code) DO NOTHING;

-- 4. Keep one existing individual learner as a Free Dev Student example for development
-- if none is marked yet, while all other existing/new individual accounts remain subscription-based.
DO $$
DECLARE
  v_dev_user_id UUID;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.student_profiles WHERE is_free_dev_account = true
  ) THEN
    SELECT u.id
    INTO v_dev_user_id
    FROM auth.users u
    JOIN public.user_roles ur ON ur.user_id = u.id
    JOIN public.roles r ON r.id = ur.role_id
    WHERE r.name = 'STUDENT'
      AND NOT EXISTS (
        SELECT 1 FROM public.school_students ss WHERE ss.linked_user_id = u.id
      )
    ORDER BY u.created_at ASC
    LIMIT 1;

    IF v_dev_user_id IS NOT NULL THEN
      INSERT INTO public.student_profiles (user_id, is_free_dev_account)
      VALUES (v_dev_user_id, true)
      ON CONFLICT (user_id) DO UPDATE
      SET is_free_dev_account = true;
    END IF;
  END IF;
END;
$$;

-- 5. RLS & Grants for individual_plans
ALTER TABLE public.individual_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS individual_plans_select_policy ON public.individual_plans;
CREATE POLICY individual_plans_select_policy ON public.individual_plans
  FOR SELECT
  USING (
    is_active = true
    OR public.has_platform_role('SUPER_ADMIN')
  );

DROP POLICY IF EXISTS individual_plans_write_policy ON public.individual_plans;
CREATE POLICY individual_plans_write_policy ON public.individual_plans
  FOR ALL
  USING (public.has_platform_role('SUPER_ADMIN'))
  WITH CHECK (public.has_platform_role('SUPER_ADMIN'));

GRANT ALL ON TABLE public.individual_plans TO service_role;
GRANT SELECT ON TABLE public.individual_plans TO authenticated, anon;

NOTIFY pgrst, 'reload schema';
