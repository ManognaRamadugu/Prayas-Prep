import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { SupabaseAdminService } from '../common/supabase-admin.service';
import { NotificationsService } from '../notifications/notifications.service';

export type StudentMetrics = {
  submittedSessions: number;
  submittedSelfPractices: number;
  submittedTests: number;
  bestTestPercentage: number;
  avgTestPercentage: number;
  overallAccuracy: number;
  streakDays: number;
  masteredChaptersCount: number;
  maxComebackDelta: number;
  accuracyImprovementDelta: number;
};

@Injectable()
export class RewardsService {
  // In-memory rate limit buckets for coupon validation to deter brute-force guessing
  private readonly validateBuckets = new Map<string, number[]>();

  constructor(
    private readonly supa: SupabaseAdminService,
    private readonly notifications: NotificationsService,
  ) {}

  private get db() {
    return this.supa.db;
  }

  private async isB2cUser(userId: string): Promise<boolean> {
    const { data } = await this.db
      .from('school_students')
      .select('id')
      .eq('linked_user_id', userId)
      .limit(1);
    return (data?.length ?? 0) === 0;
  }

  private async requireB2cStudent(token: string) {
    const auth = await this.supa.authenticate(token, ['STUDENT']);
    const access = await this.supa.getStudentAccessState(auth.userId);
    if (access.isSchoolStudent) {
      throw new ForbiddenException(
        'Achievements and badges are available exclusively for individual learners.',
      );
    }
    if (!access.hasFullAccess) {
      throw new ForbiddenException(
        'SUBSCRIPTION_REQUIRED: Subscribe to unlock your achievements and badges.',
      );
    }
    return auth.userId;
  }

  private async requireSuperAdmin(token: string) {
    return this.supa.authenticate(token, ['SUPER_ADMIN']);
  }

  private enforceValidationRateLimit(userId: string) {
    const now = Date.now();
    const windowMs = 60_000;
    const recent = (this.validateBuckets.get(userId) ?? []).filter(
      (ts) => now - ts < windowMs,
    );
    if (recent.length >= 20) {
      throw new HttpException(
        'Too many coupon validation requests. Please wait a minute.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    recent.push(now);
    this.validateBuckets.set(userId, recent);
  }

  private generateCouponCode(prefix: string): string {
    const clean = prefix
      .replace(/[^A-Za-z0-9]/g, '')
      .toUpperCase()
      .slice(0, 8) || 'PRAYAS';
    const suffix = randomBytes(3).toString('hex').toUpperCase();
    return `${clean}-${suffix}`;
  }

  private computeStreakDays(activityDates: string[]): number {
    if (!activityDates.length) return 0;
    const daySet = new Set(
      activityDates
        .map((d) => String(d).slice(0, 10))
        .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)),
    );
    if (!daySet.size) return 0;

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const todayIso = today.toISOString().slice(0, 10);

    const yesterday = new Date(today.getTime() - 86_400_000);
    const yesterdayIso = yesterday.toISOString().slice(0, 10);

    let cursor: Date;
    if (daySet.has(todayIso)) {
      cursor = today;
    } else if (daySet.has(yesterdayIso)) {
      cursor = yesterday;
    } else {
      return 0;
    }

    let streak = 0;
    while (daySet.has(cursor.toISOString().slice(0, 10))) {
      streak += 1;
      cursor = new Date(cursor.getTime() - 86_400_000);
    }
    return streak;
  }

  async computeStudentMetrics(userId: string): Promise<StudentMetrics> {
    const [attemptsRes, studyRes] = await Promise.all([
      this.db
        .from('attempts')
        .select(`
          id,
          test_id,
          submitted_at,
          tests(test_type),
          results(total_questions, attempted_questions, correct_answers, percentage)
        `)
        .eq('student_id', userId)
        .eq('status', 'SUBMITTED')
        .order('submitted_at', { ascending: true }),
      this.db
        .from('study_sessions')
        .select('started_at, duration_seconds')
        .eq('user_id', userId)
        .gte('duration_seconds', 60),
    ]);

    const attempts = attemptsRes.data ?? [];
    const submittedSessions = attempts.length;

    let totalAttempted = 0;
    let totalCorrect = 0;
    let submittedSelfPractices = 0;
    const testPercentages: number[] = [];
    const chronologicalPercentages: number[] = [];
    const sessionAccuracies: number[] = [];
    const practiceDates: string[] = [];

    for (const a of attempts) {
      const testObj = Array.isArray(a.tests) ? a.tests[0] : a.tests;
      const tType = testObj?.test_type;
      const isAssessment =
        Boolean(a.test_id) && Boolean(tType) && tType !== 'PRACTICE';
      const isSelfPractice = !isAssessment;

      if (isSelfPractice) {
        submittedSelfPractices += 1;
        if (a.submitted_at) practiceDates.push(a.submitted_at);
      }

      const res = Array.isArray(a.results) ? a.results[0] : a.results;
      if (!res) continue;

      const attQ = Number(res.attempted_questions ?? 0);
      const corQ = Number(res.correct_answers ?? 0);
      const pct = Number(res.percentage ?? 0);

      totalAttempted += attQ;
      totalCorrect += corQ;
      chronologicalPercentages.push(pct);
      if (attQ > 0) {
        sessionAccuracies.push((corQ / attQ) * 100);
      }

      if (isAssessment) {
        testPercentages.push(pct);
      }
    }

    for (const s of studyRes.data ?? []) {
      if (s.started_at) practiceDates.push(s.started_at);
    }

    const submittedTests = testPercentages.length;
    const bestTestPercentage = testPercentages.length
      ? Math.max(...testPercentages)
      : 0;
    const avgTestPercentage = testPercentages.length
      ? Number(
          (
            testPercentages.reduce((sum, p) => sum + p, 0) /
            testPercentages.length
          ).toFixed(2),
        )
      : 0;
    const overallAccuracy =
      totalAttempted > 0
        ? Number(((totalCorrect / totalAttempted) * 100).toFixed(2))
        : 0;

    let maxComebackDelta = 0;
    for (let i = 1; i < chronologicalPercentages.length; i++) {
      const diff = chronologicalPercentages[i] - chronologicalPercentages[i - 1];
      if (diff > maxComebackDelta) maxComebackDelta = Number(diff.toFixed(2));
    }

    let accuracyImprovementDelta = 0;
    if (sessionAccuracies.length >= 4) {
      const recentSlice = sessionAccuracies.slice(-2);
      const earlierSlice = sessionAccuracies.slice(0, -2);
      const recentAvg =
        recentSlice.reduce((s, v) => s + v, 0) / recentSlice.length;
      const earlierAvg =
        earlierSlice.reduce((s, v) => s + v, 0) / earlierSlice.length;
      accuracyImprovementDelta = Number(
        Math.max(0, recentAvg - earlierAvg).toFixed(2),
      );
    }

    // Chapter mastery: chapters with >= 5 answered questions and >= 80% accuracy
    let masteredChaptersCount = 0;
    if (attempts.length > 0) {
      const { data: aqRows } = await this.db
        .from('attempt_questions')
        .select('id, question_id')
        .in(
          'attempt_id',
          attempts.map((a: any) => a.id),
        );

      if (aqRows?.length) {
        const aqIds = aqRows.map((r: any) => r.id);
        const qIds = [...new Set(aqRows.map((r: any) => r.question_id))];
        const [saRes, qtRes] = await Promise.all([
          this.db
            .from('student_answers')
            .select('attempt_question_id, is_correct')
            .in('attempt_question_id', aqIds),
          this.db
            .from('question_topics')
            .select('question_id, topics!inner(chapter_id)')
            .in('question_id', qIds),
        ]);

        const ansByAq = new Map<string, boolean>(
          (saRes.data ?? []).map((s: any) => [
            s.attempt_question_id,
            Boolean(s.is_correct),
          ]),
        );
        const chaptersByQ = new Map<string, Set<string>>();
        for (const qt of qtRes.data ?? []) {
          const topicObj = Array.isArray((qt as any).topics)
            ? (qt as any).topics[0]
            : (qt as any).topics;
          const chId = topicObj?.chapter_id;
          if (!chId) continue;
          const set = chaptersByQ.get(qt.question_id) ?? new Set<string>();
          set.add(chId);
          chaptersByQ.set(qt.question_id, set);
        }

        const chapterStats = new Map<
          string,
          { attempted: number; correct: number }
        >();
        for (const aq of aqRows) {
          if (!ansByAq.has(aq.id)) continue;
          const isCorrect = ansByAq.get(aq.id)!;
          for (const chId of chaptersByQ.get(aq.question_id) ?? []) {
            const cur = chapterStats.get(chId) ?? { attempted: 0, correct: 0 };
            cur.attempted += 1;
            if (isCorrect) cur.correct += 1;
            chapterStats.set(chId, cur);
          }
        }

        for (const st of chapterStats.values()) {
          if (st.attempted >= 5 && (st.correct / st.attempted) * 100 >= 80) {
            masteredChaptersCount += 1;
          }
        }
      }
    }

    return {
      submittedSessions,
      submittedSelfPractices,
      submittedTests,
      bestTestPercentage,
      avgTestPercentage,
      overallAccuracy,
      streakDays: this.computeStreakDays(practiceDates),
      masteredChaptersCount,
      maxComebackDelta,
      accuracyImprovementDelta,
    };
  }

  private evaluateConditionProgress(badge: any, m: StudentMetrics) {
    const target = Number(badge.condition_value ?? 1);
    const minAttempts = Number(badge.min_attempts ?? 1);

    let current = 0;
    let attemptsMet = m.submittedSessions >= minAttempts;

    switch (badge.condition_type) {
      case 'SUBMITTED_SESSIONS':
        current = m.submittedSessions;
        break;
      case 'SELF_PRACTICE_SESSIONS':
        current = m.submittedSelfPractices;
        attemptsMet = m.submittedSelfPractices >= minAttempts;
        break;
      case 'PERFECT_SCORE_TEST':
        current = m.bestTestPercentage;
        attemptsMet = m.submittedTests >= minAttempts;
        break;
      case 'MIN_TEST_SCORE':
        current = m.bestTestPercentage;
        attemptsMet = m.submittedTests >= minAttempts;
        break;
      case 'HIGH_AVG_SCORE':
        current = m.avgTestPercentage;
        attemptsMet = m.submittedTests >= minAttempts;
        break;
      case 'OVERALL_ACCURACY':
        current = m.overallAccuracy;
        break;
      case 'STREAK_DAYS':
        current = m.streakDays;
        break;
      case 'CHAPTER_MASTERY_COUNT':
        current = m.masteredChaptersCount;
        break;
      case 'SUBMITTED_MOCK_TESTS':
        current = m.submittedTests;
        attemptsMet = m.submittedTests >= minAttempts;
        break;
      case 'COMEBACK_IMPROVEMENT':
        current = m.maxComebackDelta;
        break;
      case 'ACCURACY_IMPROVEMENT':
        current = m.accuracyImprovementDelta;
        break;
      default:
        current = 0;
    }

    const earned = attemptsMet && current >= target;
    const progressPercent =
      target > 0
        ? Math.min(100, Math.round((Math.max(0, current) / target) * 100))
        : earned
        ? 100
        : 0;

    return {
      earned,
      attemptsMet,
      current: Number(current.toFixed(1)),
      target,
      minAttempts,
      progressPercent,
    };
  }

  private async issueCouponForStudent(params: {
    studentId: string;
    badgeId?: string | null;
    templateId?: string | null;
    codePrefix: string;
    title: string;
    description?: string | null;
    discountPercent: number;
    validityDays: number;
    eligiblePlans: string[];
    maxRedemptions?: number;
    allowStacking?: boolean;
    issuedVia: 'AUTO' | 'EXCHANGE' | 'ADMIN';
  }) {
    const expiresAt = new Date(
      Date.now() + params.validityDays * 86_400_000,
    ).toISOString();

    for (let attempt = 0; attempt < 5; attempt++) {
      const code = this.generateCouponCode(params.codePrefix);
      const { data: created, error } = await this.db
        .from('student_coupons')
        .insert({
          student_id: params.studentId,
          badge_id: params.badgeId ?? null,
          template_id: params.templateId ?? null,
          code,
          title: params.title,
          description: params.description ?? null,
          discount_percent: params.discountPercent,
          eligible_plans:
            params.eligiblePlans.length > 0
              ? params.eligiblePlans
              : ['INDIVIDUAL_MONTHLY', 'INDIVIDUAL_ANNUAL'],
          max_redemptions: params.maxRedemptions ?? 1,
          allow_stacking: Boolean(params.allowStacking),
          status: 'AVAILABLE',
          issued_via: params.issuedVia,
          expires_at: expiresAt,
        })
        .select('*')
        .single();

      if (!error && created) {
        await this.db.from('reward_events').insert({
          student_id: params.studentId,
          event_type: 'COUPON_ISSUED',
          badge_id: params.badgeId ?? null,
          coupon_id: created.id,
          title: `${created.discount_percent}% Reward Coupon Issued`,
          details: `Code ${created.code} (${created.title}) added to your wallet.`,
        });
        return created;
      }

      // Unique conflict on auto badge coupon -> already issued, skip idempotently
      if (error?.code === '23505' && error.message?.includes('auto_badge')) {
        return null;
      }
    }

    throw new InternalServerErrorException('Unable to generate unique coupon code.');
  }

  async syncExpiredCoupons(userId: string) {
    const nowIso = new Date().toISOString();
    const { data: expiredRows } = await this.db
      .from('student_coupons')
      .update({ status: 'EXPIRED' })
      .eq('student_id', userId)
      .eq('status', 'AVAILABLE')
      .lt('expires_at', nowIso)
      .select('id, code, title');

    if (expiredRows?.length) {
      await this.db.from('reward_events').insert(
        expiredRows.map((c: any) => ({
          student_id: userId,
          event_type: 'COUPON_EXPIRED',
          coupon_id: c.id,
          title: `Coupon Expired: ${c.code}`,
          details: `${c.title} reached its validity limit.`,
        })),
      );
    }
  }

  async evaluateStudentAchievements(userId: string, triggerAttemptId?: string) {
    const isB2c = await this.isB2cUser(userId);
    if (!isB2c) {
      return { evaluated: false, newlyEarnedBadges: [] as any[] };
    }

    const [defsRes, earnedRes, metrics] = await Promise.all([
      this.db
        .from('badge_definitions')
        .select('*')
        .eq('is_active', true)
        .order('sort_order'),
      this.db
        .from('student_badges')
        .select('badge_id')
        .eq('student_id', userId),
      this.computeStudentMetrics(userId),
    ]);

    if (defsRes.error) {
      return { evaluated: false, newlyEarnedBadges: [] as any[] };
    }

    const earnedIds = new Set((earnedRes.data ?? []).map((b: any) => b.badge_id));
    const newlyEarnedBadges: any[] = [];

    for (const badge of defsRes.data ?? []) {
      if (earnedIds.has(badge.id)) continue;

      const evalResult = this.evaluateConditionProgress(badge, metrics);
      if (!evalResult.earned) continue;

      const { error: insertErr } = await this.db.from('student_badges').insert({
        student_id: userId,
        badge_id: badge.id,
        trigger_attempt_id: triggerAttemptId ?? null,
      });

      // Ignore duplicate award conflict under concurrent submits
      if (insertErr?.code === '23505') continue;
      if (insertErr) continue;

      await this.db.from('reward_events').insert({
        student_id: userId,
        event_type: 'BADGE_EARNED',
        badge_id: badge.id,
        title: `Badge Unlocked: ${badge.name}`,
        details: badge.description,
      });

      let issuedCoupon: any = null;
      if (
        badge.reward_eligible &&
        Number(badge.discount_percent) > 0 &&
        (badge.reward_mode === 'AUTO' || badge.reward_mode === 'BOTH')
      ) {
        issuedCoupon = await this.issueCouponForStudent({
          studentId: userId,
          badgeId: badge.id,
          codePrefix: badge.code.slice(0, 8),
          title: `${badge.name} Reward`,
          description: `Earned via "${badge.name}" achievement badge.`,
          discountPercent: Number(badge.discount_percent),
          validityDays: Number(badge.coupon_validity_days ?? 30),
          eligiblePlans: badge.eligible_plans ?? [
            'INDIVIDUAL_MONTHLY',
            'INDIVIDUAL_ANNUAL',
          ],
          issuedVia: 'AUTO',
        }).catch(() => null);
      }

      newlyEarnedBadges.push({
        id: badge.id,
        code: badge.code,
        name: badge.name,
        tier: badge.tier,
        discountPercent: issuedCoupon?.discount_percent ?? 0,
        couponCode: issuedCoupon?.code ?? null,
      });

      this.notifications
        .notifyUsers({
          userIds: [userId],
          roleTarget: 'INDIVIDUAL_STUDENT',
          category: 'BADGE_EARNED',
          title: `Badge Unlocked: ${badge.name}`,
          body: `Congratulations! You unlocked the ${badge.tier} badge "${badge.name}".`,
          actionUrl: '/rewards',
          metadata: { badgeId: badge.id, badgeCode: badge.code, tier: badge.tier },
          dedupeKeyPrefix: `badge-earned:${badge.id}`,
        })
        .catch(() => {});
    }

    return { evaluated: true, newlyEarnedBadges };
  }

  async getStudentWallet(token: string) {
    const userId = await this.requireB2cStudent(token);

    await this.syncExpiredCoupons(userId);
    await this.evaluateStudentAchievements(userId);

    const [defsRes, earnedRes, couponsRes, eventsRes, metrics] =
      await Promise.all([
        this.db
          .from('badge_definitions')
          .select('*')
          .eq('is_active', true)
          .order('sort_order'),
        this.db
          .from('student_badges')
          .select('id, badge_id, earned_at, exchanged_at')
          .eq('student_id', userId)
          .order('earned_at', { ascending: false }),
        this.db
          .from('student_coupons')
          .select('*')
          .eq('student_id', userId)
          .order('issued_at', { ascending: false }),
        this.db
          .from('reward_events')
          .select('*')
          .eq('student_id', userId)
          .order('created_at', { ascending: false })
          .limit(50),
        this.computeStudentMetrics(userId),
      ]);

    const defs = defsRes.data ?? [];
    const defMap = new Map<string, any>(defs.map((d: any) => [d.id, d]));
    const earnedMap = new Map<string, any>(
      (earnedRes.data ?? []).map((e: any) => [e.badge_id, e]),
    );
    const allCoupons = couponsRes.data ?? [];

    const earnedBadges = (earnedRes.data ?? [])
      .map((eb: any) => {
        const def = defMap.get(eb.badge_id);
        if (!def) return null;

        const hasExchangeableMode =
          def.reward_eligible &&
          Number(def.discount_percent) > 0 &&
          (def.reward_mode === 'EXCHANGE' || def.reward_mode === 'BOTH');
        const hasActiveCouponFromBadge = allCoupons.some(
          (c: any) =>
            c.badge_id === def.id &&
            c.issued_via === 'EXCHANGE' &&
            c.status === 'AVAILABLE',
        );
        const canExchange =
          hasExchangeableMode &&
          !hasActiveCouponFromBadge &&
          (!eb.exchanged_at || Boolean(def.allow_repeat_exchange));

        return {
          ...def,
          earnedAt: eb.earned_at,
          exchangedAt: eb.exchanged_at,
          canExchange,
        };
      })
      .filter(Boolean);

    const lockedAchievements = defs
      .filter((d: any) => !earnedMap.has(d.id))
      .map((d: any) => {
        const p = this.evaluateConditionProgress(d, metrics);
        return {
          ...d,
          progressCurrent: p.current,
          progressTarget: p.target,
          minAttempts: p.minAttempts,
          submittedSessions: metrics.submittedSessions,
          submittedTests: metrics.submittedTests,
          progressPercent: p.progressPercent,
        };
      });

    const availableCoupons = allCoupons.filter(
      (c: any) => c.status === 'AVAILABLE',
    );
    const redeemedCoupons = allCoupons.filter(
      (c: any) => c.status === 'REDEEMED',
    );
    const expiredCoupons = allCoupons.filter(
      (c: any) => c.status === 'EXPIRED' || c.status === 'REVOKED',
    );

    return {
      overview: {
        totalBadgesEarned: earnedBadges.length,
        totalBadgesAvailable: defs.length,
        availableCoupons: availableCoupons.length,
        redeemedCoupons: redeemedCoupons.length,
        expiredCoupons: expiredCoupons.length,
        streakDays: metrics.streakDays,
        submittedSessions: metrics.submittedSessions,
        submittedSelfPractices: metrics.submittedSelfPractices,
        submittedTests: metrics.submittedTests,
        overallAccuracy: metrics.overallAccuracy,
      },
      earnedBadges,
      lockedAchievements,
      coupons: {
        available: availableCoupons,
        redeemed: redeemedCoupons,
        expired: expiredCoupons,
      },
      history: eventsRes.data ?? [],
    };
  }

  async exchangeBadgeForCoupon(token: string, badgeId: string) {
    const userId = await this.requireB2cStudent(token);

    const [earnedRes, defRes, activeExchangeCouponRes] = await Promise.all([
      this.db
        .from('student_badges')
        .select('id, exchanged_at')
        .eq('student_id', userId)
        .eq('badge_id', badgeId)
        .maybeSingle(),
      this.db
        .from('badge_definitions')
        .select('*')
        .eq('id', badgeId)
        .maybeSingle(),
      this.db
        .from('student_coupons')
        .select('id')
        .eq('student_id', userId)
        .eq('badge_id', badgeId)
        .eq('issued_via', 'EXCHANGE')
        .eq('status', 'AVAILABLE')
        .limit(1),
    ]);

    if (!earnedRes.data) {
      throw new ForbiddenException(
        'You must earn this achievement badge before exchanging it.',
      );
    }
    const badge = defRes.data;
    if (!badge || !badge.is_active) {
      throw new NotFoundException('Badge not found or inactive.');
    }
    if (
      !badge.reward_eligible ||
      Number(badge.discount_percent) <= 0 ||
      (badge.reward_mode !== 'EXCHANGE' && badge.reward_mode !== 'BOTH')
    ) {
      throw new BadRequestException(
        'This badge is not configured for manual coupon exchange.',
      );
    }
    if (earnedRes.data.exchanged_at && !badge.allow_repeat_exchange) {
      throw new ConflictException(
        'This achievement badge has already been exchanged for a coupon.',
      );
    }
    if ((activeExchangeCouponRes.data?.length ?? 0) > 0) {
      throw new ConflictException(
        'You already have an unused coupon from this badge.',
      );
    }

    const coupon = await this.issueCouponForStudent({
      studentId: userId,
      badgeId: badge.id,
      codePrefix: `${badge.code.slice(0, 6)}EX`,
      title: `${badge.name} Exchange Reward`,
      description: `Exchanged from your "${badge.name}" badge.`,
      discountPercent: Number(badge.discount_percent),
      validityDays: Number(badge.coupon_validity_days ?? 30),
      eligiblePlans: badge.eligible_plans ?? [
        'INDIVIDUAL_MONTHLY',
        'INDIVIDUAL_ANNUAL',
      ],
      issuedVia: 'EXCHANGE',
    });

    await this.db
      .from('student_badges')
      .update({ exchanged_at: new Date().toISOString() })
      .eq('id', earnedRes.data.id)
      .eq('student_id', userId);

    await this.db.from('reward_events').insert({
      student_id: userId,
      event_type: 'BADGE_EXCHANGED',
      badge_id: badge.id,
      coupon_id: coupon?.id ?? null,
      title: `Exchanged Badge: ${badge.name}`,
      details: `Received ${badge.discount_percent}% reward coupon (${coupon?.code}).`,
    });

    return { coupon };
  }

  async validateCouponForStudent(
    token: string,
    body: { code: string; planCode: string },
  ) {
    const userId = await this.requireB2cStudent(token);
    this.enforceValidationRateLimit(userId);

    const code = body?.code?.trim().toUpperCase();
    const planCode = body?.planCode?.trim().toUpperCase();

    if (!code || !planCode) {
      throw new BadRequestException('Coupon code and plan code are required.');
    }

    await this.syncExpiredCoupons(userId);

    const { data: coupon, error } = await this.db
      .from('student_coupons')
      .select('*')
      .eq('code', code)
      .eq('student_id', userId)
      .maybeSingle();

    if (error) {
      throw new InternalServerErrorException('Unable to validate coupon.');
    }
    if (!coupon) {
      throw new NotFoundException(
        'Invalid coupon code or not issued to your account.',
      );
    }
    if (coupon.status !== 'AVAILABLE') {
      throw new BadRequestException(
        `This coupon cannot be applied because its status is ${coupon.status}.`,
      );
    }
    if (new Date(coupon.expires_at).getTime() <= Date.now()) {
      await this.syncExpiredCoupons(userId);
      throw new BadRequestException('This coupon has expired.');
    }
    if (coupon.redemption_count >= coupon.max_redemptions) {
      throw new BadRequestException(
        'This coupon has reached its maximum redemption limit.',
      );
    }

    const plans: string[] = Array.isArray(coupon.eligible_plans)
      ? coupon.eligible_plans.map((p: string) => p.toUpperCase())
      : [];
    if (plans.length > 0 && !plans.includes(planCode)) {
      throw new BadRequestException(
        `This coupon is not valid for ${planCode}. Eligible plans: ${plans.join(', ')}.`,
      );
    }

    if (Number(coupon.min_attempts_required ?? 0) > 0) {
      const { count } = await this.db
        .from('attempts')
        .select('id', { count: 'exact', head: true })
        .eq('student_id', userId)
        .eq('status', 'SUBMITTED');
      if ((count ?? 0) < Number(coupon.min_attempts_required)) {
        throw new BadRequestException(
          `Requires at least ${coupon.min_attempts_required} submitted sessions to redeem.`,
        );
      }
    }

    return {
      valid: true,
      couponId: coupon.id,
      code: coupon.code,
      title: coupon.title,
      discountPercent: Number(coupon.discount_percent),
      eligiblePlans: plans,
      allowStacking: Boolean(coupon.allow_stacking),
      expiresAt: coupon.expires_at,
      message: `Verified! Eligible for ${coupon.discount_percent}% discount on ${planCode}. Coupon will only be consumed upon confirmed subscription checkout.`,
    };
  }

  /**
   * Ready-to-wire atomic redemption helper for future payment confirmation webhooks/handlers.
   * Never invoked on failed or cancelled checkout.
   */
  async redeemCouponAtomic(userId: string, code: string, planCode: string) {
    const cleanCode = code.trim().toUpperCase();
    const cleanPlan = planCode.trim().toUpperCase();

    const { data: coupon } = await this.db
      .from('student_coupons')
      .select('*')
      .eq('code', cleanCode)
      .eq('student_id', userId)
      .maybeSingle();

    if (!coupon || coupon.status !== 'AVAILABLE') {
      throw new BadRequestException('Coupon is not available for redemption.');
    }
    if (new Date(coupon.expires_at).getTime() <= Date.now()) {
      throw new BadRequestException('Coupon has expired.');
    }
    if (
      Array.isArray(coupon.eligible_plans) &&
      coupon.eligible_plans.length > 0 &&
      !coupon.eligible_plans.map((p: string) => p.toUpperCase()).includes(cleanPlan)
    ) {
      throw new BadRequestException('Coupon is not eligible for this plan.');
    }

    const nextCount = Number(coupon.redemption_count ?? 0) + 1;
    const nextStatus =
      nextCount >= Number(coupon.max_redemptions ?? 1)
        ? 'REDEEMED'
        : 'AVAILABLE';

    const { data: updated, error } = await this.db
      .from('student_coupons')
      .update({
        redemption_count: nextCount,
        status: nextStatus,
        redeemed_at: new Date().toISOString(),
        redeemed_plan_code: cleanPlan,
      })
      .eq('id', coupon.id)
      .eq('student_id', userId)
      .eq('status', 'AVAILABLE')
      .eq('redemption_count', coupon.redemption_count)
      .select('*')
      .maybeSingle();

    if (error || !updated) {
      throw new ConflictException(
        'Coupon redemption conflict. Please refresh and try again.',
      );
    }

    await this.db.from('reward_events').insert({
      student_id: userId,
      event_type: 'COUPON_REDEEMED',
      badge_id: coupon.badge_id ?? null,
      coupon_id: coupon.id,
      title: `Coupon Redeemed: ${coupon.code}`,
      details: `Applied ${coupon.discount_percent}% discount to ${cleanPlan}.`,
    });

    return updated;
  }

  // ------------------------------------------------------------------
  // SUPER ADMIN REWARDS MANAGEMENT & ANALYTICS
  // ------------------------------------------------------------------

  async adminListBadges(token: string) {
    await this.requireSuperAdmin(token);
    const { data, error } = await this.db
      .from('badge_definitions')
      .select('*')
      .order('sort_order');
    if (error) {
      throw new InternalServerErrorException('Unable to load badges.');
    }
    return data ?? [];
  }

  async adminCreateBadge(token: string, body: any) {
    await this.requireSuperAdmin(token);
    const code = body.code?.trim().toUpperCase().replace(/[^A-Z0-9_]+/g, '_');
    const name = body.name?.trim();
    const description = body.description?.trim();
    if (!code || !name || !description) {
      throw new BadRequestException('Code, name, and description are required.');
    }

    const discountPercent = Number(body.discount_percent ?? 0);
    if (discountPercent < 0 || discountPercent > 100) {
      throw new BadRequestException('Discount percent must be 0 to 100.');
    }

    const { data, error } = await this.db
      .from('badge_definitions')
      .insert({
        code,
        name,
        category: body.category || 'ACADEMIC_PERFORMANCE',
        description,
        tier: body.tier || 'SILVER',
        icon_key: body.icon_key || 'trophy',
        condition_type: body.condition_type || 'SUBMITTED_SESSIONS',
        condition_value: Number(body.condition_value ?? 1),
        min_attempts: Math.max(1, Number(body.min_attempts ?? 1)),
        reward_eligible: Boolean(body.reward_eligible),
        reward_mode: body.reward_mode || 'AUTO',
        discount_percent: discountPercent,
        coupon_validity_days: Math.max(
          1,
          Number(body.coupon_validity_days ?? 30),
        ),
        eligible_plans: Array.isArray(body.eligible_plans)
          ? body.eligible_plans
          : ['INDIVIDUAL_MONTHLY', 'INDIVIDUAL_ANNUAL'],
        allow_repeat_exchange: Boolean(body.allow_repeat_exchange),
        is_active: body.is_active !== false,
        sort_order: Number(body.sort_order ?? 99),
      })
      .select('*')
      .single();

    if (error?.code === '23505') {
      throw new ConflictException('A badge with this code already exists.');
    }
    if (error) {
      throw new InternalServerErrorException(
        `Unable to create badge: ${error.message}`,
      );
    }
    return data;
  }

  async adminUpdateBadge(token: string, id: string, body: any) {
    await this.requireSuperAdmin(token);
    const update: Record<string, any> = { updated_at: new Date().toISOString() };

    if (body.name !== undefined) update.name = String(body.name).trim();
    if (body.description !== undefined)
      update.description = String(body.description).trim();
    if (body.category !== undefined) update.category = body.category;
    if (body.tier !== undefined) update.tier = body.tier;
    if (body.icon_key !== undefined) update.icon_key = body.icon_key;
    if (body.condition_type !== undefined)
      update.condition_type = body.condition_type;
    if (body.condition_value !== undefined)
      update.condition_value = Number(body.condition_value);
    if (body.min_attempts !== undefined)
      update.min_attempts = Math.max(1, Number(body.min_attempts));
    if (body.reward_eligible !== undefined)
      update.reward_eligible = Boolean(body.reward_eligible);
    if (body.reward_mode !== undefined) update.reward_mode = body.reward_mode;
    if (body.discount_percent !== undefined) {
      const d = Number(body.discount_percent);
      if (d < 0 || d > 100) {
        throw new BadRequestException('Discount percent must be 0 to 100.');
      }
      update.discount_percent = d;
    }
    if (body.coupon_validity_days !== undefined) {
      update.coupon_validity_days = Math.max(
        1,
        Number(body.coupon_validity_days),
      );
    }
    if (Array.isArray(body.eligible_plans)) {
      update.eligible_plans = body.eligible_plans;
    }
    if (body.allow_repeat_exchange !== undefined) {
      update.allow_repeat_exchange = Boolean(body.allow_repeat_exchange);
    }
    if (body.is_active !== undefined) update.is_active = Boolean(body.is_active);

    const { data, error } = await this.db
      .from('badge_definitions')
      .update(update)
      .eq('id', id)
      .select('*')
      .maybeSingle();

    if (error) {
      throw new InternalServerErrorException('Unable to update badge.');
    }
    if (!data) throw new NotFoundException('Badge not found.');
    return data;
  }

  async adminListCouponsAndTemplates(token: string) {
    await this.requireSuperAdmin(token);

    const [templatesRes, couponsRes, usersPageRes] = await Promise.all([
      this.db
        .from('coupon_templates')
        .select('*')
        .order('created_at', { ascending: false }),
      this.db
        .from('student_coupons')
        .select('*')
        .order('issued_at', { ascending: false })
        .limit(200),
      this.db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    ]);

    const userMap = new Map<string, any>(
      (usersPageRes.data?.users ?? []).map((u: any) => [u.id, u] as [string, any]),
    );

    const coupons = (couponsRes.data ?? []).map((c: any) => {
      const u = userMap.get(c.student_id);
      return {
        ...c,
        studentName:
          u?.user_metadata?.full_name ?? u?.email?.split('@')[0] ?? 'Learner',
        studentEmail: u?.email ?? null,
      };
    });

    return {
      templates: templatesRes.data ?? [],
      coupons,
    };
  }

  async adminCreateCouponTemplate(token: string, body: any) {
    await this.requireSuperAdmin(token);
    const codePrefix = body.code_prefix
      ?.trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    const name = body.name?.trim();
    const discountPercent = Number(body.discount_percent ?? 0);

    if (!codePrefix || !name || discountPercent <= 0 || discountPercent > 100) {
      throw new BadRequestException(
        'Valid prefix, name, and percentage discount (1-100) are required.',
      );
    }

    const { data, error } = await this.db
      .from('coupon_templates')
      .insert({
        code_prefix: codePrefix,
        name,
        description: body.description?.trim() || null,
        discount_percent: discountPercent,
        validity_days: Math.max(1, Number(body.validity_days ?? 30)),
        eligible_plans: Array.isArray(body.eligible_plans)
          ? body.eligible_plans
          : ['INDIVIDUAL_MONTHLY', 'INDIVIDUAL_ANNUAL'],
        max_redemptions_per_coupon: Math.max(
          1,
          Number(body.max_redemptions_per_coupon ?? 1),
        ),
        allow_stacking: Boolean(body.allow_stacking),
        is_active: body.is_active !== false,
      })
      .select('*')
      .single();

    if (error?.code === '23505') {
      throw new ConflictException('A template with this code prefix already exists.');
    }
    if (error) {
      throw new InternalServerErrorException('Unable to create coupon template.');
    }
    return data;
  }

  async adminToggleCouponTemplate(
    token: string,
    id: string,
    isActive: boolean,
  ) {
    await this.requireSuperAdmin(token);
    const { data, error } = await this.db
      .from('coupon_templates')
      .update({ is_active: isActive, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select('*')
      .maybeSingle();

    if (error || !data) throw new NotFoundException('Template not found.');
    return data;
  }

  async adminIssueTemplateCouponToB2cStudent(
    token: string,
    body: { templateId: string; studentEmail: string },
  ) {
    await this.requireSuperAdmin(token);
    const email = body.studentEmail?.trim().toLowerCase();
    if (!email || !body.templateId) {
      throw new BadRequestException('Template and student email are required.');
    }

    const [tplRes, usersPageRes] = await Promise.all([
      this.db
        .from('coupon_templates')
        .select('*')
        .eq('id', body.templateId)
        .maybeSingle(),
      this.db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    ]);

    if (!tplRes.data || !tplRes.data.is_active) {
      throw new NotFoundException('Active coupon template not found.');
    }

    const users: any[] = usersPageRes.data?.users ?? [];
    const matchedUser = users.find(
      (u: any) => u.email?.toLowerCase() === email,
    );
    if (!matchedUser) {
      throw new NotFoundException('No student account found with that email.');
    }

    const isB2c = await this.isB2cUser(matchedUser.id);
    if (!isB2c) {
      throw new BadRequestException(
        'Coupons can only be issued to individual learners, not school-linked students.',
      );
    }

    const coupon = await this.issueCouponForStudent({
      studentId: matchedUser.id,
      templateId: tplRes.data.id,
      codePrefix: tplRes.data.code_prefix,
      title: tplRes.data.name,
      description: tplRes.data.description,
      discountPercent: Number(tplRes.data.discount_percent),
      validityDays: Number(tplRes.data.validity_days ?? 30),
      eligiblePlans: tplRes.data.eligible_plans ?? [
        'INDIVIDUAL_MONTHLY',
        'INDIVIDUAL_ANNUAL',
      ],
      maxRedemptions: Number(tplRes.data.max_redemptions_per_coupon ?? 1),
      allowStacking: Boolean(tplRes.data.allow_stacking),
      issuedVia: 'ADMIN',
    });

    return coupon;
  }

  async adminRevokeCoupon(token: string, couponId: string) {
    await this.requireSuperAdmin(token);
    const { data, error } = await this.db
      .from('student_coupons')
      .update({ status: 'REVOKED' })
      .eq('id', couponId)
      .eq('status', 'AVAILABLE')
      .select('*')
      .maybeSingle();

    if (error || !data) {
      throw new NotFoundException('Available coupon not found.');
    }
    return data;
  }

  async adminGetAnalytics(token: string) {
    await this.requireSuperAdmin(token);

    const [defsRes, awardedRes, couponsRes, eventsRes] = await Promise.all([
      this.db.from('badge_definitions').select('id, name, category, tier'),
      this.db.from('student_badges').select('id, badge_id, earned_at'),
      this.db.from('student_coupons').select('id, status, issued_via, discount_percent'),
      this.db
        .from('reward_events')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(30),
    ]);

    const defs = defsRes.data ?? [];
    const defMap = new Map<string, any>(defs.map((d: any) => [d.id, d]));
    const awarded = awardedRes.data ?? [];
    const coupons = couponsRes.data ?? [];

    const badgeCounts = new Map<string, number>();
    const categoryCounts = new Map<string, number>();
    for (const row of awarded) {
      badgeCounts.set(row.badge_id, (badgeCounts.get(row.badge_id) ?? 0) + 1);
      const def = defMap.get(row.badge_id);
      if (def?.category) {
        categoryCounts.set(
          def.category,
          (categoryCounts.get(def.category) ?? 0) + 1,
        );
      }
    }

    const mostEarnedBadges = Array.from(badgeCounts.entries())
      .map(([badgeId, count]) => ({
        badgeId,
        name: defMap.get(badgeId)?.name ?? 'Badge',
        category: defMap.get(badgeId)?.category ?? '',
        tier: defMap.get(badgeId)?.tier ?? 'BRONZE',
        count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const popularCategories = Array.from(categoryCounts.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);

    const redeemedCount = coupons.filter((c: any) => c.status === 'REDEEMED').length;
    const availableCount = coupons.filter((c: any) => c.status === 'AVAILABLE').length;
    const expiredCount = coupons.filter((c: any) => c.status === 'EXPIRED').length;
    const redemptionRatePercent =
      coupons.length > 0
        ? Number(((redeemedCount / coupons.length) * 100).toFixed(1))
        : 0;

    return {
      summary: {
        totalBadgesConfigured: defs.length,
        totalBadgesAwarded: awarded.length,
        totalCouponsGenerated: coupons.length,
        availableCoupons: availableCount,
        redeemedCoupons: redeemedCount,
        expiredCoupons: expiredCount,
        redemptionRatePercent,
      },
      mostEarnedBadges,
      popularCategories,
      recentEvents: eventsRes.data ?? [],
    };
  }
}
