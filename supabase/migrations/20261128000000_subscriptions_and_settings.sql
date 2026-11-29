-- Prayas Prep: School Subscriptions & User/School Settings Migration (Idempotent)

-- 1. School settings JSONB column on schools
ALTER TABLE IF EXISTS public.schools
  ADD COLUMN IF NOT EXISTS settings JSONB NOT NULL DEFAULT '{}'::jsonb;

-- 2. School Subscriptions table
CREATE TABLE IF NOT EXISTS public.school_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  plan_name TEXT NOT NULL DEFAULT 'STANDARD',
  billing_cycle TEXT NOT NULL DEFAULT 'ANNUAL',
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  max_students INTEGER NOT NULL DEFAULT 500,
  amount_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
  starts_at DATE NOT NULL DEFAULT CURRENT_DATE,
  ends_at DATE NOT NULL DEFAULT (CURRENT_DATE + INTERVAL '365 days')::date,
  auto_renew BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (school_id)
);

CREATE INDEX IF NOT EXISTS idx_school_subscriptions_school_id
  ON public.school_subscriptions(school_id);

CREATE INDEX IF NOT EXISTS idx_school_subscriptions_status
  ON public.school_subscriptions(status);

-- Ensure every existing school has an initial subscription row if missing
INSERT INTO public.school_subscriptions (school_id, plan_name, billing_cycle, status, max_students, amount_inr)
SELECT id, 'STANDARD', 'ANNUAL', CASE WHEN status = 'ACTIVE' THEN 'ACTIVE' ELSE 'SUSPENDED' END, 500, 0
FROM public.schools
ON CONFLICT (school_id) DO NOTHING;

-- 3. User Preferences table for Profile & Settings across all 3 roles
CREATE TABLE IF NOT EXISTS public.user_preferences (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  phone TEXT,
  bio TEXT,
  preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Enable RLS & define policies
ALTER TABLE public.school_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS school_subscriptions_select_policy ON public.school_subscriptions;
CREATE POLICY school_subscriptions_select_policy ON public.school_subscriptions
  FOR SELECT
  USING (
    public.has_platform_role('SUPER_ADMIN')
    OR (
      public.has_platform_role('SCHOOL_ADMIN')
      AND school_id = public.current_school_admin_school_id()
    )
  );

DROP POLICY IF EXISTS school_subscriptions_write_policy ON public.school_subscriptions;
CREATE POLICY school_subscriptions_write_policy ON public.school_subscriptions
  FOR ALL
  USING (public.has_platform_role('SUPER_ADMIN'))
  WITH CHECK (public.has_platform_role('SUPER_ADMIN'));

DROP POLICY IF EXISTS user_preferences_self_policy ON public.user_preferences;
CREATE POLICY user_preferences_self_policy ON public.user_preferences
  FOR ALL
  USING (user_id = auth.uid() OR public.has_platform_role('SUPER_ADMIN'))
  WITH CHECK (user_id = auth.uid() OR public.has_platform_role('SUPER_ADMIN'));

-- 5. Grants for service_role & authenticated
GRANT ALL ON TABLE public.school_subscriptions TO service_role;
GRANT ALL ON TABLE public.user_preferences TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.school_subscriptions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_preferences TO authenticated;

NOTIFY pgrst, 'reload schema';
