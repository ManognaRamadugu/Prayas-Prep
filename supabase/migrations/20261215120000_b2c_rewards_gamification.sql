-- Prayas Prep: Gamification, Achievement Badges, Rewards Wallet & Coupons (Idempotent)
-- Applies exclusively to independent learners (school-linked accounts remain unaffected).

-- 1. Master Badge Definitions & Reward Rules
CREATE TABLE IF NOT EXISTS public.badge_definitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (
    category IN (
      'ACADEMIC_PERFORMANCE',
      'CONSISTENCY',
      'LEARNING_ACHIEVEMENT',
      'IMPROVEMENT'
    )
  ),
  description TEXT NOT NULL,
  tier TEXT NOT NULL DEFAULT 'BRONZE' CHECK (
    tier IN ('BRONZE', 'SILVER', 'GOLD', 'PLATINUM')
  ),
  icon_key TEXT NOT NULL DEFAULT 'trophy',
  condition_type TEXT NOT NULL,
  condition_value NUMERIC(8,2) NOT NULL DEFAULT 1,
  min_attempts INTEGER NOT NULL DEFAULT 1 CHECK (min_attempts >= 1),
  reward_eligible BOOLEAN NOT NULL DEFAULT false,
  reward_mode TEXT NOT NULL DEFAULT 'AUTO' CHECK (
    reward_mode IN ('AUTO', 'EXCHANGE', 'BOTH')
  ),
  discount_percent INTEGER NOT NULL DEFAULT 0 CHECK (
    discount_percent >= 0 AND discount_percent <= 100
  ),
  coupon_validity_days INTEGER NOT NULL DEFAULT 30 CHECK (
    coupon_validity_days >= 1
  ),
  eligible_plans TEXT[] NOT NULL DEFAULT ARRAY['INDIVIDUAL_MONTHLY', 'INDIVIDUAL_ANNUAL']::text[],
  allow_repeat_exchange BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.badge_definitions
  DROP CONSTRAINT IF EXISTS badge_definitions_condition_type_check;

ALTER TABLE public.badge_definitions
  ADD CONSTRAINT badge_definitions_condition_type_check CHECK (
    condition_type IN (
      'SUBMITTED_SESSIONS',
      'SELF_PRACTICE_SESSIONS',
      'PERFECT_SCORE_TEST',
      'MIN_TEST_SCORE',
      'HIGH_AVG_SCORE',
      'OVERALL_ACCURACY',
      'STREAK_DAYS',
      'CHAPTER_MASTERY_COUNT',
      'SUBMITTED_MOCK_TESTS',
      'COMEBACK_IMPROVEMENT',
      'ACCURACY_IMPROVEMENT'
    )
  );

CREATE INDEX IF NOT EXISTS idx_badge_definitions_active_sort
  ON public.badge_definitions(is_active, sort_order);

-- 2. Earned Badges per Individual Learner
CREATE TABLE IF NOT EXISTS public.student_badges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  badge_id UUID NOT NULL REFERENCES public.badge_definitions(id) ON DELETE CASCADE,
  trigger_attempt_id UUID REFERENCES public.attempts(id) ON DELETE SET NULL,
  earned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  exchanged_at TIMESTAMPTZ,
  UNIQUE (student_id, badge_id)
);

CREATE INDEX IF NOT EXISTS idx_student_badges_student
  ON public.student_badges(student_id, earned_at DESC);

-- 3. Coupon Templates (Admin-configured promo / reward templates)
CREATE TABLE IF NOT EXISTS public.coupon_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code_prefix TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  discount_percent INTEGER NOT NULL CHECK (
    discount_percent > 0 AND discount_percent <= 100
  ),
  validity_days INTEGER NOT NULL DEFAULT 30 CHECK (validity_days >= 1),
  eligible_plans TEXT[] NOT NULL DEFAULT ARRAY['INDIVIDUAL_MONTHLY', 'INDIVIDUAL_ANNUAL']::text[],
  max_redemptions_per_coupon INTEGER NOT NULL DEFAULT 1 CHECK (
    max_redemptions_per_coupon >= 1
  ),
  allow_stacking BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Student Wallet Coupons
CREATE TABLE IF NOT EXISTS public.student_coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  badge_id UUID REFERENCES public.badge_definitions(id) ON DELETE SET NULL,
  template_id UUID REFERENCES public.coupon_templates(id) ON DELETE SET NULL,
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT,
  discount_percent INTEGER NOT NULL CHECK (
    discount_percent > 0 AND discount_percent <= 100
  ),
  eligible_plans TEXT[] NOT NULL DEFAULT ARRAY['INDIVIDUAL_MONTHLY', 'INDIVIDUAL_ANNUAL']::text[],
  min_attempts_required INTEGER NOT NULL DEFAULT 0 CHECK (
    min_attempts_required >= 0
  ),
  max_redemptions INTEGER NOT NULL DEFAULT 1 CHECK (max_redemptions >= 1),
  redemption_count INTEGER NOT NULL DEFAULT 0 CHECK (redemption_count >= 0),
  allow_stacking BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK (
    status IN ('AVAILABLE', 'REDEEMED', 'EXPIRED', 'REVOKED')
  ),
  issued_via TEXT NOT NULL DEFAULT 'AUTO' CHECK (
    issued_via IN ('AUTO', 'EXCHANGE', 'ADMIN')
  ),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  redeemed_at TIMESTAMPTZ,
  redeemed_plan_code TEXT
);

CREATE INDEX IF NOT EXISTS idx_student_coupons_student_status
  ON public.student_coupons(student_id, status, expires_at);

CREATE UNIQUE INDEX IF NOT EXISTS idx_student_coupons_unique_auto_badge
  ON public.student_coupons(student_id, badge_id)
  WHERE badge_id IS NOT NULL AND issued_via = 'AUTO';

-- 5. Reward & Achievement Audit History
CREATE TABLE IF NOT EXISTS public.reward_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (
    event_type IN (
      'BADGE_EARNED',
      'COUPON_ISSUED',
      'BADGE_EXCHANGED',
      'COUPON_REDEEMED',
      'COUPON_EXPIRED'
    )
  ),
  badge_id UUID REFERENCES public.badge_definitions(id) ON DELETE SET NULL,
  coupon_id UUID REFERENCES public.student_coupons(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reward_events_student_created
  ON public.reward_events(student_id, created_at DESC);

-- 6. RLS Policies (strict individual learner ownership + SUPER_ADMIN management)
ALTER TABLE public.badge_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_badges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reward_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS badge_definitions_select_policy ON public.badge_definitions;
CREATE POLICY badge_definitions_select_policy ON public.badge_definitions
  FOR SELECT
  USING (
    public.has_platform_role('SUPER_ADMIN')
    OR (is_active = true AND public.has_platform_role('STUDENT'))
  );

DROP POLICY IF EXISTS badge_definitions_write_policy ON public.badge_definitions;
CREATE POLICY badge_definitions_write_policy ON public.badge_definitions
  FOR ALL
  USING (public.has_platform_role('SUPER_ADMIN'))
  WITH CHECK (public.has_platform_role('SUPER_ADMIN'));

DROP POLICY IF EXISTS coupon_templates_select_policy ON public.coupon_templates;
CREATE POLICY coupon_templates_select_policy ON public.coupon_templates
  FOR SELECT
  USING (public.has_platform_role('SUPER_ADMIN'));

DROP POLICY IF EXISTS coupon_templates_write_policy ON public.coupon_templates;
CREATE POLICY coupon_templates_write_policy ON public.coupon_templates
  FOR ALL
  USING (public.has_platform_role('SUPER_ADMIN'))
  WITH CHECK (public.has_platform_role('SUPER_ADMIN'));

DROP POLICY IF EXISTS student_badges_select_policy ON public.student_badges;
CREATE POLICY student_badges_select_policy ON public.student_badges
  FOR SELECT
  USING (
    public.has_platform_role('SUPER_ADMIN')
    OR (
      student_id = auth.uid()
      AND NOT EXISTS (
        SELECT 1 FROM public.school_students ss
        WHERE ss.linked_user_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS student_coupons_select_policy ON public.student_coupons;
CREATE POLICY student_coupons_select_policy ON public.student_coupons
  FOR SELECT
  USING (
    public.has_platform_role('SUPER_ADMIN')
    OR (
      student_id = auth.uid()
      AND NOT EXISTS (
        SELECT 1 FROM public.school_students ss
        WHERE ss.linked_user_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS reward_events_select_policy ON public.reward_events;
CREATE POLICY reward_events_select_policy ON public.reward_events
  FOR SELECT
  USING (
    public.has_platform_role('SUPER_ADMIN')
    OR (
      student_id = auth.uid()
      AND NOT EXISTS (
        SELECT 1 FROM public.school_students ss
        WHERE ss.linked_user_id = auth.uid()
      )
    )
  );

-- 7. Grants
GRANT ALL ON TABLE public.badge_definitions TO service_role;
GRANT ALL ON TABLE public.student_badges TO service_role;
GRANT ALL ON TABLE public.coupon_templates TO service_role;
GRANT ALL ON TABLE public.student_coupons TO service_role;
GRANT ALL ON TABLE public.reward_events TO service_role;

GRANT SELECT ON TABLE public.badge_definitions TO authenticated;
GRANT SELECT ON TABLE public.student_badges TO authenticated;
GRANT SELECT ON TABLE public.student_coupons TO authenticated;
GRANT SELECT ON TABLE public.reward_events TO authenticated;

-- 8. Replace unagreed starter badges (if any exist without student awards) & seed agreed milestone badges
DELETE FROM public.badge_definitions
WHERE code IN (
  'FIRST_STEP', 'DEDICATED_LEARNER', 'STREAK_7', 'STREAK_15', 'STREAK_30',
  'TOP_PERFORMER', 'PERFECT_SCORE', 'EXCELLENCE_AWARD', 'ACCURACY_MASTER',
  'CHAPTER_MASTER', 'MOCK_TEST_CHAMPION', 'COMEBACK_STAR', 'ACCURACY_IMPROVER'
)
AND NOT EXISTS (
  SELECT 1 FROM public.student_badges sb WHERE sb.badge_id = public.badge_definitions.id
);

-- Consistency Ladder: 4 tiers x 4 weekly levels (16 badges) + 30 Self-Practice Tests badge
-- Discounts/rewards are deferred and can be enabled per badge anytime from Super Admin.
INSERT INTO public.badge_definitions (
  code, name, category, description, tier, icon_key,
  condition_type, condition_value, min_attempts,
  reward_eligible, reward_mode, discount_percent, coupon_validity_days, sort_order
)
VALUES
  -- Month 1: Bronze (Weeks 1-4)
  ('CONSISTENCY_BRONZE_W1', 'Daily Practice · Bronze Level 1 (Week 1)', 'CONSISTENCY', 'Complete daily practice consistently for 7 consecutive days (Week 1).', 'BRONZE', 'flame', 'STREAK_DAYS', 7, 1, false, 'AUTO', 0, 30, 1),
  ('CONSISTENCY_BRONZE_W2', 'Daily Practice · Bronze Level 2 (Week 2)', 'CONSISTENCY', 'Complete daily practice consistently for 14 consecutive days (Week 2).', 'BRONZE', 'flame', 'STREAK_DAYS', 14, 1, false, 'AUTO', 0, 30, 2),
  ('CONSISTENCY_BRONZE_W3', 'Daily Practice · Bronze Level 3 (Week 3)', 'CONSISTENCY', 'Complete daily practice consistently for 21 consecutive days (Week 3).', 'BRONZE', 'flame', 'STREAK_DAYS', 21, 1, false, 'AUTO', 0, 30, 3),
  ('CONSISTENCY_BRONZE_W4', 'Daily Practice · Bronze Level 4 (Week 4)', 'CONSISTENCY', 'Complete 1 full month of daily practice (28 consecutive days).', 'BRONZE', 'flame', 'STREAK_DAYS', 28, 1, false, 'AUTO', 0, 30, 4),

  -- Month 2: Silver (Weeks 1-4)
  ('CONSISTENCY_SILVER_W1', 'Daily Practice · Silver Level 1 (Week 5)', 'CONSISTENCY', 'Maintain daily practice for 35 consecutive days (Month 2 · Week 1).', 'SILVER', 'flame', 'STREAK_DAYS', 35, 1, false, 'AUTO', 0, 30, 5),
  ('CONSISTENCY_SILVER_W2', 'Daily Practice · Silver Level 2 (Week 6)', 'CONSISTENCY', 'Maintain daily practice for 42 consecutive days (Month 2 · Week 2).', 'SILVER', 'flame', 'STREAK_DAYS', 42, 1, false, 'AUTO', 0, 30, 6),
  ('CONSISTENCY_SILVER_W3', 'Daily Practice · Silver Level 3 (Week 7)', 'CONSISTENCY', 'Maintain daily practice for 49 consecutive days (Month 2 · Week 3).', 'SILVER', 'flame', 'STREAK_DAYS', 49, 1, false, 'AUTO', 0, 30, 7),
  ('CONSISTENCY_SILVER_W4', 'Daily Practice · Silver Level 4 (Week 8)', 'CONSISTENCY', 'Complete 2 months of daily practice (56 consecutive days).', 'SILVER', 'flame', 'STREAK_DAYS', 56, 1, false, 'AUTO', 0, 30, 8),

  -- Month 3: Gold (Weeks 1-4)
  ('CONSISTENCY_GOLD_W1', 'Daily Practice · Gold Level 1 (Week 9)', 'CONSISTENCY', 'Maintain daily practice for 63 consecutive days (Month 3 · Week 1).', 'GOLD', 'crown', 'STREAK_DAYS', 63, 1, false, 'AUTO', 0, 30, 9),
  ('CONSISTENCY_GOLD_W2', 'Daily Practice · Gold Level 2 (Week 10)', 'CONSISTENCY', 'Maintain daily practice for 70 consecutive days (Month 3 · Week 2).', 'GOLD', 'crown', 'STREAK_DAYS', 70, 1, false, 'AUTO', 0, 30, 10),
  ('CONSISTENCY_GOLD_W3', 'Daily Practice · Gold Level 3 (Week 11)', 'CONSISTENCY', 'Maintain daily practice for 77 consecutive days (Month 3 · Week 3).', 'GOLD', 'crown', 'STREAK_DAYS', 77, 1, false, 'AUTO', 0, 30, 11),
  ('CONSISTENCY_GOLD_W4', 'Daily Practice · Gold Level 4 (Week 12)', 'CONSISTENCY', 'Complete 3 months of daily practice (84 consecutive days).', 'GOLD', 'crown', 'STREAK_DAYS', 84, 1, false, 'AUTO', 0, 30, 12),

  -- Month 4: Platinum (Weeks 1-4)
  ('CONSISTENCY_PLATINUM_W1', 'Daily Practice · Platinum Level 1 (Week 13)', 'CONSISTENCY', 'Maintain daily practice for 91 consecutive days (Month 4 · Week 1).', 'PLATINUM', 'sparkles', 'STREAK_DAYS', 91, 1, false, 'AUTO', 0, 30, 13),
  ('CONSISTENCY_PLATINUM_W2', 'Daily Practice · Platinum Level 2 (Week 14)', 'CONSISTENCY', 'Maintain daily practice for 98 consecutive days (Month 4 · Week 2).', 'PLATINUM', 'sparkles', 'STREAK_DAYS', 98, 1, false, 'AUTO', 0, 30, 14),
  ('CONSISTENCY_PLATINUM_W3', 'Daily Practice · Platinum Level 3 (Week 15)', 'CONSISTENCY', 'Maintain daily practice for 105 consecutive days (Month 4 · Week 3).', 'PLATINUM', 'sparkles', 'STREAK_DAYS', 105, 1, false, 'AUTO', 0, 30, 15),
  ('CONSISTENCY_PLATINUM_W4', 'Daily Practice · Platinum Level 4 (Week 16)', 'CONSISTENCY', 'Complete 4 months of daily practice (112 consecutive days).', 'PLATINUM', 'trophy', 'STREAK_DAYS', 112, 1, false, 'AUTO', 0, 30, 16),

  -- Practice Exams Milestone
  ('SELF_PRACTICE_30', 'Practice Champion (30 Practice Tests)', 'LEARNING_ACHIEVEMENT', 'Complete 30 verified self-practice sessions.', 'GOLD', 'medal', 'SELF_PRACTICE_SESSIONS', 30, 30, false, 'AUTO', 0, 30, 17)
ON CONFLICT (code) DO NOTHING;

NOTIFY pgrst, 'reload schema';
