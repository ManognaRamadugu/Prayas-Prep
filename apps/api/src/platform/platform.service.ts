import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { SupabaseAdminService } from '../common/supabase-admin.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class PlatformService {
  constructor(
    private readonly supa: SupabaseAdminService,
    private readonly notifications: NotificationsService,
  ) {}

  private get db() {
    return this.supa.db;
  }

  private async requireSuperAdmin(token: string) {
    return this.supa.authenticate(token, ['SUPER_ADMIN']);
  }

  async listSchools(token: string) {
    await this.requireSuperAdmin(token);

    const { data: schools, error } = await this.db
      .from('schools')
      .select('*')
      .order('name');

    if (error) {
      throw new InternalServerErrorException('Unable to load schools.');
    }

    const schoolIds = (schools ?? []).map((s: any) => s.id);
    if (!schoolIds.length) return [];

    const [studentsRes, adminsRes, testsRes, subsRes] = await Promise.all([
      this.db
        .from('school_students')
        .select('school_id, status')
        .in('school_id', schoolIds),
      this.db
        .from('school_memberships')
        .select('school_id, status')
        .eq('membership_role', 'SCHOOL_ADMIN')
        .in('school_id', schoolIds),
      this.db
        .from('tests')
        .select('school_id')
        .in('school_id', schoolIds),
      this.db
        .from('school_subscriptions')
        .select('*')
        .in('school_id', schoolIds),
    ]);

    const studentCounts = new Map<string, { total: number; active: number }>();
    for (const row of studentsRes.data ?? []) {
      const entry = studentCounts.get(row.school_id) ?? { total: 0, active: 0 };
      entry.total += 1;
      if (row.status === 'ACTIVE') entry.active += 1;
      studentCounts.set(row.school_id, entry);
    }

    const adminCounts = new Map<string, number>();
    for (const row of adminsRes.data ?? []) {
      if (row.status === 'ACTIVE') {
        adminCounts.set(row.school_id, (adminCounts.get(row.school_id) ?? 0) + 1);
      }
    }

    const testCounts = new Map<string, number>();
    for (const row of testsRes.data ?? []) {
      if (row.school_id) {
        testCounts.set(row.school_id, (testCounts.get(row.school_id) ?? 0) + 1);
      }
    }

    const subMap = new Map<string, any>();
    if (!subsRes.error) {
      for (const row of subsRes.data ?? []) {
        subMap.set(row.school_id, row);
      }
    }

    return (schools ?? []).map((school: any) => ({
      ...school,
      student_count: studentCounts.get(school.id)?.total ?? 0,
      active_student_count: studentCounts.get(school.id)?.active ?? 0,
      admin_count: adminCounts.get(school.id) ?? 0,
      test_count: testCounts.get(school.id) ?? 0,
      subscription: subMap.get(school.id) ?? null,
    }));
  }

  async createSchool(
    token: string,
    body: {
      name: string;
      code: string;
      city?: string;
      state?: string;
      contact_email?: string;
      contact_phone?: string;
    },
  ) {
    await this.requireSuperAdmin(token);

    const name = body.name?.trim();
    const code = body.code?.trim().toUpperCase();

    if (!name || !code) {
      throw new BadRequestException('School name and code are required.');
    }

    const payload: Record<string, any> = {
      name,
      code,
      status: 'ACTIVE',
    };

    if (body.city?.trim()) payload.city = body.city.trim();
    if (body.state?.trim()) payload.state = body.state.trim();
    if (body.contact_email?.trim()) payload.contact_email = body.contact_email.trim();
    if (body.contact_phone?.trim()) payload.contact_phone = body.contact_phone.trim();

    const { data, error } = await this.db
      .from('schools')
      .insert(payload)
      .select('*')
      .single();

    if (error?.code === '23505') {
      throw new ConflictException('A school with this code already exists.');
    }

    if (error) {
      // Retry with minimal columns if optional metadata columns are absent in an older schema.
      if (error.code === 'PGRST204' || error.code === '42703') {
        const { data: fallback, error: fallbackError } = await this.db
          .from('schools')
          .insert({ name, code, status: 'ACTIVE' })
          .select('*')
          .single();

        if (fallbackError?.code === '23505') {
          throw new ConflictException('A school with this code already exists.');
        }
        if (fallbackError) {
          throw new InternalServerErrorException('Unable to create school.');
        }
        return fallback;
      }
      throw new InternalServerErrorException('Unable to create school.');
    }

    return data;
  }

  async updateSchool(
    token: string,
    schoolId: string,
    body: {
      name?: string;
      code?: string;
      status?: 'ACTIVE' | 'INACTIVE';
      city?: string;
      state?: string;
      contact_email?: string;
      contact_phone?: string;
    },
  ) {
    await this.requireSuperAdmin(token);

    const update: Record<string, any> = {};
    if (body.name !== undefined) {
      if (!body.name.trim()) throw new BadRequestException('School name cannot be empty.');
      update.name = body.name.trim();
    }
    if (body.code !== undefined) {
      if (!body.code.trim()) throw new BadRequestException('School code cannot be empty.');
      update.code = body.code.trim().toUpperCase();
    }
    if (body.status !== undefined) {
      if (body.status !== 'ACTIVE' && body.status !== 'INACTIVE') {
        throw new BadRequestException('Invalid school status.');
      }
      update.status = body.status;
    }
    if (body.city !== undefined) update.city = body.city.trim() || null;
    if (body.state !== undefined) update.state = body.state.trim() || null;
    if (body.contact_email !== undefined) update.contact_email = body.contact_email.trim() || null;
    if (body.contact_phone !== undefined) update.contact_phone = body.contact_phone.trim() || null;

    if (!Object.keys(update).length) {
      throw new BadRequestException('No school updates provided.');
    }

    const { data, error } = await this.db
      .from('schools')
      .update(update)
      .eq('id', schoolId)
      .select('*')
      .maybeSingle();

    if (error?.code === '23505') {
      throw new ConflictException('A school with this code already exists.');
    }
    if (error) {
      throw new InternalServerErrorException('Unable to update school.');
    }
    if (!data) {
      throw new NotFoundException('School not found.');
    }

    return data;
  }

  async listSchoolAdmins(token: string, schoolId: string) {
    await this.requireSuperAdmin(token);

    const { data: memberships, error } = await this.db
      .from('school_memberships')
      .select('id, school_id, user_id, membership_role, status, created_at')
      .eq('school_id', schoolId)
      .eq('membership_role', 'SCHOOL_ADMIN')
      .order('created_at', { ascending: false });

    if (error) {
      throw new InternalServerErrorException('Unable to load school admins.');
    }

    const enriched = await Promise.all(
      (memberships ?? []).map(async (m: any) => {
        const { data: userRes } = await this.db.auth.admin.getUserById(m.user_id);
        return {
          ...m,
          email: userRes?.user?.email ?? null,
          full_name: userRes?.user?.user_metadata?.full_name ?? null,
        };
      }),
    );

    return enriched;
  }

  async assignSchoolAdmin(
    token: string,
    schoolId: string,
    body: { email: string; full_name?: string; password?: string },
  ) {
    await this.requireSuperAdmin(token);

    const email = body.email?.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new BadRequestException('Valid admin email is required.');
    }

    const { data: school } = await this.db
      .from('schools')
      .select('id')
      .eq('id', schoolId)
      .maybeSingle();

    if (!school) throw new NotFoundException('School not found.');

    const { data: roleRow, error: roleLookupError } = await this.db
      .from('roles')
      .select('id')
      .eq('name', 'SCHOOL_ADMIN')
      .maybeSingle();

    if (roleLookupError || !roleRow) {
      throw new InternalServerErrorException('SCHOOL_ADMIN role not configured.');
    }

    // Look up existing user by email via Admin API listUsers.
    let targetUserId: string | null = null;
    const { data: usersPage, error: listUsersError } =
      await this.db.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });

    if (listUsersError) {
      throw new InternalServerErrorException('Unable to verify existing users.');
    }

    const matched = usersPage.users.find(
      (u) => u.email?.toLowerCase() === email,
    );

    if (matched) {
      targetUserId = matched.id;
    } else {
      if (!body.password || body.password.length < 8) {
        throw new BadRequestException(
          'Password (at least 8 characters) is required when creating a new School Admin user.',
        );
      }

      const { data: created, error: createUserError } =
        await this.db.auth.admin.createUser({
          email,
          password: body.password,
          email_confirm: true,
          user_metadata: {
            full_name: body.full_name?.trim() || email.split('@')[0],
          },
        });

      if (createUserError || !created.user) {
        throw new BadRequestException(
          createUserError?.message || 'Unable to create School Admin account.',
        );
      }
      targetUserId = created.user.id;
    }

    // Ensure SCHOOL_ADMIN role assignment exists.
    const { data: existingRole } = await this.db
      .from('user_roles')
      .select('id')
      .eq('user_id', targetUserId)
      .eq('role_id', roleRow.id)
      .maybeSingle();

    if (!existingRole) {
      const { error: assignRoleError } = await this.db
        .from('user_roles')
        .insert({ user_id: targetUserId, role_id: roleRow.id });

      if (assignRoleError) {
        throw new InternalServerErrorException('Unable to assign SCHOOL_ADMIN role.');
      }
    }

    // Ensure single active school membership rule is respected.
    const { data: existingMembership } = await this.db
      .from('school_memberships')
      .select('id, school_id, status')
      .eq('user_id', targetUserId)
      .eq('membership_role', 'SCHOOL_ADMIN')
      .maybeSingle();

    if (existingMembership) {
      if (existingMembership.school_id !== schoolId && existingMembership.status === 'ACTIVE') {
        throw new ConflictException(
          'This user is already an active School Admin for another school.',
        );
      }

      const { data: updated, error: updateError } = await this.db
        .from('school_memberships')
        .update({ school_id: schoolId, status: 'ACTIVE' })
        .eq('id', existingMembership.id)
        .select('*')
        .single();

      if (updateError) {
        throw new InternalServerErrorException('Unable to update school membership.');
      }
      return updated;
    }

    const { data: membership, error: insertError } = await this.db
      .from('school_memberships')
      .insert({
        school_id: schoolId,
        user_id: targetUserId,
        membership_role: 'SCHOOL_ADMIN',
        status: 'ACTIVE',
      })
      .select('*')
      .single();

    if (insertError) {
      throw new InternalServerErrorException('Unable to assign admin to school.');
    }

    this.notifications
      .notifyUsers({
        userIds: [targetUserId],
        roleTarget: 'SCHOOL_ADMIN',
        category: 'GENERAL',
        title: 'School Administrator Access Granted',
        body: 'You have been assigned as a School Administrator on Prayas Prep. Manage students, question banks, and tests from your dashboard.',
        actionUrl: '/school-admin',
      })
      .catch(() => {});

    return membership;
  }

  async updateSchoolAdminStatus(
    token: string,
    schoolId: string,
    membershipId: string,
    status: 'ACTIVE' | 'INACTIVE',
  ) {
    await this.requireSuperAdmin(token);

    if (status !== 'ACTIVE' && status !== 'INACTIVE') {
      throw new BadRequestException('Status must be ACTIVE or INACTIVE.');
    }

    const { data, error } = await this.db
      .from('school_memberships')
      .update({ status })
      .eq('id', membershipId)
      .eq('school_id', schoolId)
      .eq('membership_role', 'SCHOOL_ADMIN')
      .select('*')
      .maybeSingle();

    if (error) {
      throw new InternalServerErrorException('Unable to update membership status.');
    }
    if (!data) throw new NotFoundException('School admin membership not found.');
    return data;
  }

  async getSchoolExamAccess(token: string, schoolId: string) {
    await this.requireSuperAdmin(token);

    const [examsRes, accessRes] = await Promise.all([
      this.db.from('exams').select('id, name, code, is_active').order('name'),
      this.db
        .from('school_class_exam_access')
        .select('id, school_id, class_name, section, exam_id')
        .eq('school_id', schoolId)
        .order('class_name'),
    ]);

    if (examsRes.error || accessRes.error) {
      throw new InternalServerErrorException('Unable to load school exam access.');
    }

    return {
      exams: examsRes.data ?? [],
      rules: accessRes.data ?? [],
    };
  }

  async addSchoolExamAccess(
    token: string,
    schoolId: string,
    body: { class_name: string; section: string; exam_id: string },
  ) {
    await this.requireSuperAdmin(token);

    const className = body.class_name?.trim();
    const section = (body.section?.trim() || 'ALL').toUpperCase();

    if (!className || !body.exam_id) {
      throw new BadRequestException('Class name and exam are required.');
    }

    const { data, error } = await this.db
      .from('school_class_exam_access')
      .insert({
        school_id: schoolId,
        class_name: className,
        section,
        exam_id: body.exam_id,
      })
      .select('*')
      .single();

    if (error?.code === '23505') {
      throw new ConflictException('This exam access rule already exists.');
    }
    if (error) {
      throw new InternalServerErrorException('Unable to save exam access rule.');
    }

    return data;
  }

  async deleteSchoolExamAccess(token: string, schoolId: string, ruleId: string) {
    await this.requireSuperAdmin(token);

    const { error } = await this.db
      .from('school_class_exam_access')
      .delete()
      .eq('id', ruleId)
      .eq('school_id', schoolId);

    if (error) {
      throw new InternalServerErrorException('Unable to remove exam access rule.');
    }

    return { deleted: true };
  }

  async getPlatformOverview(token: string) {
    await this.requireSuperAdmin(token);

    const [
      schoolsRes,
      studentsRes,
      questionsRes,
      testsRes,
      attemptsRes,
      examsRes,
      studentRoleRes,
      studentProfilesRes,
    ] = await Promise.all([
      this.db.from('schools').select('*'),
      this.db.from('school_students').select('id, school_id, status, linked_user_id'),
      this.db.from('questions').select('*'),
      this.db.from('tests').select('*'),
      this.db.from('attempts').select('id, status, score'),
      this.db.from('exams').select('id, name, code, is_active'),
      this.db.from('roles').select('id').eq('name', 'STUDENT').maybeSingle(),
      this.db
        .from('student_profiles')
        .select('user_id, preparation_path, onboarding_completed'),
    ]);

    const firstError =
      schoolsRes.error ||
      studentsRes.error ||
      questionsRes.error ||
      testsRes.error ||
      attemptsRes.error ||
      examsRes.error;

    if (firstError) {
      console.error('Platform overview error:', {
        schools: schoolsRes.error?.message,
        students: studentsRes.error?.message,
        questions: questionsRes.error?.message,
        tests: testsRes.error?.message,
        attempts: attemptsRes.error?.message,
        exams: examsRes.error?.message,
      });
      throw new InternalServerErrorException(
        `Unable to load platform overview: ${firstError.message}`,
      );
    }

    const schools = schoolsRes.data ?? [];
    const students = studentsRes.data ?? [];
    const questions = questionsRes.data ?? [];
    const tests = testsRes.data ?? [];
    const attempts = attemptsRes.data ?? [];
    const exams = examsRes.data ?? [];

    let studentUserIds: string[] = [];
    if (studentRoleRes.data?.id) {
      const { data: studentRoleRows } = await this.db
        .from('user_roles')
        .select('user_id')
        .eq('role_id', studentRoleRes.data.id);
      studentUserIds = (studentRoleRows ?? []).map((r: any) => r.user_id);
    }

    const linkedSchoolUserIds = new Set(
      students.map((s: any) => s.linked_user_id).filter(Boolean),
    );
    const b2cUserIds = studentUserIds.filter((uid) => !linkedSchoolUserIds.has(uid));
    const b2cUserIdSet = new Set(b2cUserIds);

    const b2cProfiles = (studentProfilesRes.data ?? []).filter((p: any) =>
      b2cUserIdSet.has(p.user_id),
    );
    const b2cOnboardedStudents = b2cProfiles.filter(
      (p: any) => Boolean(p.onboarding_completed),
    ).length;

    const b2cExamCounts = new Map<string, number>();
    for (const p of b2cProfiles) {
      const code = p.preparation_path || 'UNSET';
      b2cExamCounts.set(code, (b2cExamCounts.get(code) ?? 0) + 1);
    }
    const b2cBreakdownByExam = Array.from(b2cExamCounts.entries()).map(
      ([examCode, count]) => ({ examCode, count }),
    );

    const questionsByStatus: Record<string, number> = {};
    const questionsByDifficulty: Record<string, number> = {};
    for (const q of questions) {
      questionsByStatus[q.status] = (questionsByStatus[q.status] ?? 0) + 1;
      questionsByDifficulty[q.difficulty] =
        (questionsByDifficulty[q.difficulty] ?? 0) + 1;
    }

    const schoolBreakdown = schools.map((s: any) => {
      const schoolStudents = students.filter((st: any) => st.school_id === s.id);
      const schoolTests = tests.filter((t: any) => t.school_id === s.id);
      return {
        id: s.id,
        name: s.name,
        code: s.code ?? '—',
        status: s.status,
        totalStudents: schoolStudents.length,
        activeStudents: schoolStudents.filter((st: any) => st.status === 'ACTIVE').length,
        activatedStudents: schoolStudents.filter((st: any) => Boolean(st.linked_user_id)).length,
        totalTests: schoolTests.length,
      };
    });

    const platformTests = tests.filter((t: any) => !t.school_id).length;
    const schoolTests = tests.filter((t: any) => Boolean(t.school_id)).length;

    return {
      summary: {
        totalSchools: schools.length,
        activeSchools: schools.filter((s: any) => s.status === 'ACTIVE').length,
        totalStudents: students.length,
        activatedStudents: students.filter((s: any) => Boolean(s.linked_user_id)).length,
        b2cStudents: b2cUserIds.length,
        b2cOnboardedStudents,
        totalQuestions: questions.length,
        masterQuestions: questions.filter((q: any) => !q.school_id).length,
        publishedQuestions: questionsByStatus['PUBLISHED'] ?? 0,
        pendingReviewQuestions: questionsByStatus['PENDING_REVIEW'] ?? 0,
        totalTests: tests.length,
        platformTests,
        schoolTests,
        totalAttempts: attempts.length,
        submittedAttempts: attempts.filter((a: any) => a.status === 'SUBMITTED').length,
        activeExams: exams.filter((e: any) => e.is_active).length,
      },
      questionsByStatus,
      questionsByDifficulty,
      schoolBreakdown,
      b2cBreakdownByExam,
      exams,
    };
  }

  async listSubscriptions(token: string) {
    await this.requireSuperAdmin(token);

    const [schoolsRes, subsRes, studentsRes, adminsRes] = await Promise.all([
      this.db
        .from('schools')
        .select('id, name, code, status, city, state, contact_email')
        .order('name'),
      this.db.from('school_subscriptions').select('*'),
      this.db.from('school_students').select('school_id, status'),
      this.db
        .from('school_memberships')
        .select('school_id, status')
        .eq('membership_role', 'SCHOOL_ADMIN'),
    ]);

    if (schoolsRes.error) {
      throw new InternalServerErrorException('Unable to load schools.');
    }
    if (subsRes.error) {
      throw new InternalServerErrorException(
        `Unable to load subscriptions: ${subsRes.error.message}`,
      );
    }

    const subMap = new Map(
      (subsRes.data ?? []).map((s: any) => [s.school_id, s]),
    );

    const studentCounts = new Map<string, { total: number; active: number }>();
    for (const st of studentsRes.data ?? []) {
      const c = studentCounts.get(st.school_id) ?? { total: 0, active: 0 };
      c.total += 1;
      if (st.status === 'ACTIVE') c.active += 1;
      studentCounts.set(st.school_id, c);
    }

    const adminCounts = new Map<string, number>();
    for (const adm of adminsRes.data ?? []) {
      if (adm.status === 'ACTIVE') {
        adminCounts.set(adm.school_id, (adminCounts.get(adm.school_id) ?? 0) + 1);
      }
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const items = (schoolsRes.data ?? []).map((school: any) => {
      const sub = subMap.get(school.id) ?? {
        school_id: school.id,
        plan_name: 'TRIAL',
        billing_cycle: 'ANNUAL',
        status: school.status === 'ACTIVE' ? 'TRIAL' : 'SUSPENDED',
        max_students: 100,
        amount_inr: 0,
        starts_at: new Date().toISOString().slice(0, 10),
        ends_at: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
        auto_renew: false,
        notes: null,
      };

      const endDate = sub.ends_at ? new Date(sub.ends_at) : null;
      const daysRemaining = endDate
        ? Math.ceil((endDate.getTime() - today.getTime()) / 86400000)
        : 0;

      let effectiveStatus = sub.status;
      if (sub.status !== 'SUSPENDED') {
        if (daysRemaining < 0) effectiveStatus = 'EXPIRED';
        else if (daysRemaining <= 14 && sub.status === 'ACTIVE') {
          effectiveStatus = 'EXPIRING_SOON';
        }
      }

      const counts = studentCounts.get(school.id) ?? { total: 0, active: 0 };

      return {
        school,
        subscription: sub,
        effectiveStatus,
        daysRemaining,
        activeStudents: counts.active,
        totalStudents: counts.total,
        activeAdmins: adminCounts.get(school.id) ?? 0,
      };
    });

    const totalRevenue = items.reduce(
      (sum, item) => sum + Number(item.subscription.amount_inr ?? 0),
      0,
    );

    return {
      summary: {
        totalSchools: items.length,
        activeCount: items.filter((i) => i.effectiveStatus === 'ACTIVE').length,
        trialCount: items.filter((i) => i.effectiveStatus === 'TRIAL').length,
        expiringSoonCount: items.filter(
          (i) => i.effectiveStatus === 'EXPIRING_SOON',
        ).length,
        expiredOrSuspendedCount: items.filter((i) =>
          ['EXPIRED', 'SUSPENDED'].includes(i.effectiveStatus),
        ).length,
        totalCommittedRevenueInr: totalRevenue,
      },
      items,
    };
  }

  async upsertSubscription(
    token: string,
    schoolId: string,
    body: {
      plan_name?: string;
      billing_cycle?: string;
      status?: string;
      max_students?: number;
      amount_inr?: number;
      starts_at?: string;
      ends_at?: string;
      auto_renew?: boolean;
      notes?: string;
    },
  ) {
    await this.requireSuperAdmin(token);

    const { data: school } = await this.db
      .from('schools')
      .select('id')
      .eq('id', schoolId)
      .maybeSingle();

    if (!school) throw new NotFoundException('School not found.');

    const allowedPlans = ['TRIAL', 'STANDARD', 'PRO', 'ENTERPRISE'];
    const allowedCycles = ['MONTHLY', 'QUARTERLY', 'ANNUAL'];
    const allowedStatuses = ['TRIAL', 'ACTIVE', 'EXPIRED', 'SUSPENDED'];

    const plan = body.plan_name?.toUpperCase() || 'STANDARD';
    const cycle = body.billing_cycle?.toUpperCase() || 'ANNUAL';
    const status = body.status?.toUpperCase() || 'ACTIVE';

    if (!allowedPlans.includes(plan)) {
      throw new BadRequestException('Invalid subscription plan.');
    }
    if (!allowedCycles.includes(cycle)) {
      throw new BadRequestException('Invalid billing cycle.');
    }
    if (!allowedStatuses.includes(status)) {
      throw new BadRequestException('Invalid subscription status.');
    }

    const maxStudents = Number(body.max_students ?? 500);
    if (!Number.isFinite(maxStudents) || maxStudents < 1) {
      throw new BadRequestException('Max students must be at least 1.');
    }

    const amountInr = Number(body.amount_inr ?? 0);
    if (!Number.isFinite(amountInr) || amountInr < 0) {
      throw new BadRequestException('Amount must be non-negative.');
    }

    const startsAt =
      body.starts_at || new Date().toISOString().slice(0, 10);
    const endsAt =
      body.ends_at ||
      new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);

    const { data, error } = await this.db
      .from('school_subscriptions')
      .upsert(
        {
          school_id: schoolId,
          plan_name: plan,
          billing_cycle: cycle,
          status,
          max_students: Math.round(maxStudents),
          amount_inr: amountInr,
          starts_at: startsAt,
          ends_at: endsAt,
          auto_renew: Boolean(body.auto_renew),
          notes: body.notes?.trim() || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'school_id' },
      )
      .select('*')
      .single();

    if (error) {
      throw new InternalServerErrorException(
        `Unable to save subscription: ${error.message}`,
      );
    }

    this.notifications
      .notifySchoolAdmins(schoolId, {
        category: 'SUBSCRIPTION_UPDATE',
        title: 'School Subscription Updated',
        body: `Plan updated to ${plan} (${status}) with ${Math.round(maxStudents)} student seats, valid through ${endsAt}.`,
        actionUrl: '/school-admin/settings',
      })
      .catch(() => {});

    return data;
  }

  // ------------------------------------------------------------------
  // B2C INDIVIDUAL LEARNERS & PLATFORM TESTS
  // ------------------------------------------------------------------

  private buildUserMap(users: any[] = []): Map<string, any> {
    return new Map<string, any>(
      users.map((u: any) => [u.id, u] as [string, any]),
    );
  }

  async listB2cStudents(token: string) {
    await this.requireSuperAdmin(token);

    const { data: studentRole } = await this.db
      .from('roles')
      .select('id')
      .eq('name', 'STUDENT')
      .maybeSingle();

    if (!studentRole?.id) return [];

    const [roleRowsRes, schoolStudentsRes, profilesRes, attemptsRes, usersPageRes] =
      await Promise.all([
        this.db
          .from('user_roles')
          .select('user_id')
          .eq('role_id', studentRole.id),
        this.db.from('school_students').select('linked_user_id'),
        this.db
          .from('student_profiles')
          .select(
            'user_id, preparation_path, grade_id, onboarding_completed, grades(id, name, code)',
          ),
        this.db.from('attempts').select('student_id, status'),
        this.db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      ]);

    const linkedSchoolUserIds = new Set(
      (schoolStudentsRes.data ?? [])
        .map((r: any) => r.linked_user_id)
        .filter(Boolean),
    );

    const b2cIds = (roleRowsRes.data ?? [])
      .map((r: any) => r.user_id)
      .filter((uid: string) => !linkedSchoolUserIds.has(uid));

    if (!b2cIds.length) return [];

    const profileMap = new Map<string, any>(
      (profilesRes.data ?? []).map((p: any) => [p.user_id, p] as [string, any]),
    );
    const userMap = this.buildUserMap(usersPageRes.data?.users);

    const attemptMap = new Map<string, { total: number; submitted: number }>();
    for (const a of attemptsRes.data ?? []) {
      const cur = attemptMap.get(a.student_id) ?? { total: 0, submitted: 0 };
      cur.total += 1;
      if (a.status === 'SUBMITTED') cur.submitted += 1;
      attemptMap.set(a.student_id, cur);
    }

    return b2cIds
      .map((uid) => {
        const u = userMap.get(uid);
        const sp = profileMap.get(uid);
        const gradeObj = Array.isArray(sp?.grades) ? sp.grades[0] : sp?.grades;
        const att = attemptMap.get(uid) ?? { total: 0, submitted: 0 };
        return {
          userId: uid,
          fullName:
            u?.user_metadata?.full_name ??
            u?.email?.split('@')[0] ??
            'Student',
          email: u?.email ?? null,
          preparationPath: sp?.preparation_path ?? null,
          gradeName: gradeObj?.name ?? null,
          onboardingCompleted: Boolean(sp?.onboarding_completed),
          attemptsCount: att.total,
          submittedAttempts: att.submitted,
          createdAt: u?.created_at ?? null,
          lastSignInAt: u?.last_sign_in_at ?? null,
        };
      })
      .sort((a, b) =>
        String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')),
      );
  }

  private async validateMasterTestQuestions(questionIds: string[]) {
    const uniqueIds = [...new Set(questionIds)].filter(Boolean);
    if (!uniqueIds.length) {
      throw new BadRequestException('Select at least one question for the test.');
    }

    const { data: questions, error } = await this.db
      .from('questions')
      .select('id, school_id, marks, status, is_active')
      .in('id', uniqueIds);

    if (error) {
      throw new InternalServerErrorException('Unable to verify test questions.');
    }
    if (!questions || questions.length !== uniqueIds.length) {
      throw new BadRequestException('One or more selected questions do not exist.');
    }

    for (const q of questions) {
      if (q.school_id !== null || q.status !== 'PUBLISHED' || !q.is_active) {
        throw new BadRequestException(
          'Platform tests can only include active, published Master Question Bank items.',
        );
      }
    }

    const totalMarks = questions.reduce(
      (sum: number, q: any) => sum + Number(q.marks ?? 1),
      0,
    );
    return { uniqueIds, totalMarks };
  }

  async listPlatformTests(token: string) {
    await this.requireSuperAdmin(token);

    const { data: tests, error } = await this.db
      .from('tests')
      .select(`
        id,
        school_id,
        curriculum_id,
        name,
        description,
        test_type,
        duration_minutes,
        total_questions,
        total_marks,
        is_active,
        created_at,
        curricula(id, name, exams(id, name, code))
      `)
      .is('school_id', null)
      .order('created_at', { ascending: false });

    if (error) {
      throw new InternalServerErrorException(
        `Unable to load platform tests: ${error.message}`,
      );
    }

    const testIds = (tests ?? []).map((t: any) => t.id);
    if (!testIds.length) return [];

    const { data: attempts } = await this.db
      .from('attempts')
      .select('id, test_id, status')
      .in('test_id', testIds);

    const attemptMap = new Map<string, { total: number; submitted: number }>();
    for (const a of attempts ?? []) {
      const curr = attemptMap.get(a.test_id) ?? { total: 0, submitted: 0 };
      curr.total += 1;
      if (a.status === 'SUBMITTED') curr.submitted += 1;
      attemptMap.set(a.test_id, curr);
    }

    return (tests ?? []).map((t: any) => ({
      ...t,
      attempt_count: attemptMap.get(t.id)?.total ?? 0,
      submitted_count: attemptMap.get(t.id)?.submitted ?? 0,
    }));
  }

  async createPlatformTest(
    token: string,
    body: {
      curriculum_id: string;
      name: string;
      description?: string;
      test_type: 'MOCK' | 'WEEKLY' | 'PRACTICE' | 'CHAPTER_TEST';
      duration_minutes: number;
      is_active?: boolean;
      question_ids: string[];
    },
  ) {
    const auth = await this.requireSuperAdmin(token);

    if (!body.name?.trim() || !body.curriculum_id) {
      throw new BadRequestException('Test name and curriculum are required.');
    }
    const duration = Number(body.duration_minutes ?? 60);
    if (!Number.isFinite(duration) || duration < 1 || duration > 600) {
      throw new BadRequestException('Duration must be between 1 and 600 minutes.');
    }

    const { uniqueIds, totalMarks } = await this.validateMasterTestQuestions(
      body.question_ids ?? [],
    );

    const { data: test, error } = await this.db
      .from('tests')
      .insert({
        school_id: null,
        curriculum_id: body.curriculum_id,
        name: body.name.trim(),
        description: body.description?.trim() || null,
        test_type: body.test_type || 'MOCK',
        duration_minutes: Math.round(duration),
        total_questions: uniqueIds.length,
        total_marks: totalMarks,
        is_active: body.is_active !== false,
        created_by: auth.userId,
      })
      .select('*')
      .single();

    if (error || !test) {
      throw new InternalServerErrorException('Unable to create platform test.');
    }

    try {
      const { error: tqError } = await this.db.from('test_questions').insert(
        uniqueIds.map((qId, idx) => ({
          test_id: test.id,
          question_id: qId,
          question_order: idx + 1,
        })),
      );
      if (tqError) throw tqError;
      if (test.is_active) {
        this.notifications
          .notifyPlatformTestPublished({
            testId: test.id,
            testName: test.name,
            testType: test.test_type,
            curriculumId: test.curriculum_id,
          })
          .catch(() => {});
      }
      return test;
    } catch {
      await this.db.from('tests').delete().eq('id', test.id);
      throw new InternalServerErrorException(
        'Test questions could not be saved.',
      );
    }
  }

  async getPlatformTestDetail(token: string, testId: string) {
    await this.requireSuperAdmin(token);

    const { data: test, error } = await this.db
      .from('tests')
      .select(`
        *,
        curricula(id, name, exams(id, name, code))
      `)
      .eq('id', testId)
      .is('school_id', null)
      .maybeSingle();

    if (error) throw new InternalServerErrorException('Unable to load test.');
    if (!test) throw new NotFoundException('Platform test not found.');

    const [tqRes, attemptsRes, usersPageRes] = await Promise.all([
      this.db
        .from('test_questions')
        .select(
          'id, question_order, questions(id, question_text, question_type, difficulty, marks)',
        )
        .eq('test_id', testId)
        .order('question_order'),
      this.db
        .from('attempts')
        .select(`
          id,
          student_id,
          status,
          started_at,
          submitted_at,
          score,
          results(total_questions, attempted_questions, correct_answers, incorrect_answers, skipped_questions, total_score, percentage)
        `)
        .eq('test_id', testId)
        .order('created_at', { ascending: false }),
      this.db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    ]);

    const userMap = this.buildUserMap(usersPageRes.data?.users);

    const attempts = (attemptsRes.data ?? []).map((a: any) => {
      const u = userMap.get(a.student_id);
      const result = Array.isArray(a.results) ? a.results[0] : a.results;
      return {
        ...a,
        student_name:
          u?.user_metadata?.full_name ??
          u?.email?.split('@')[0] ??
          'Student',
        student_email: u?.email ?? null,
        result: result ?? null,
      };
    });

    return {
      test,
      questions: tqRes.data ?? [],
      attempts,
    };
  }

  async updatePlatformTest(
    token: string,
    testId: string,
    body: {
      name?: string;
      description?: string;
      test_type?: 'MOCK' | 'WEEKLY' | 'PRACTICE' | 'CHAPTER_TEST';
      duration_minutes?: number;
      is_active?: boolean;
      question_ids?: string[];
    },
  ) {
    await this.requireSuperAdmin(token);

    const { data: existing } = await this.db
      .from('tests')
      .select('id, school_id')
      .eq('id', testId)
      .maybeSingle();

    if (!existing) throw new NotFoundException('Platform test not found.');
    if (existing.school_id !== null) {
      throw new NotFoundException(
        'Platform test management only applies to platform-wide tests.',
      );
    }

    const update: Record<string, any> = {};
    if (body.name !== undefined) {
      if (!body.name.trim()) throw new BadRequestException('Test name cannot be empty.');
      update.name = body.name.trim();
    }
    if (body.description !== undefined) {
      update.description = body.description.trim() || null;
    }
    if (body.test_type !== undefined) update.test_type = body.test_type;
    if (body.duration_minutes !== undefined) {
      update.duration_minutes = Math.round(Number(body.duration_minutes));
    }
    if (body.is_active !== undefined) update.is_active = body.is_active;

    if (body.question_ids) {
      const { uniqueIds, totalMarks } = await this.validateMasterTestQuestions(
        body.question_ids,
      );
      update.total_questions = uniqueIds.length;
      update.total_marks = totalMarks;

      await this.db.from('test_questions').delete().eq('test_id', testId);
      const { error: tqErr } = await this.db.from('test_questions').insert(
        uniqueIds.map((qId, idx) => ({
          test_id: testId,
          question_id: qId,
          question_order: idx + 1,
        })),
      );
      if (tqErr) {
        throw new InternalServerErrorException('Unable to update test questions.');
      }
    }

    if (Object.keys(update).length > 0) {
      const { error } = await this.db
        .from('tests')
        .update(update)
        .eq('id', testId)
        .is('school_id', null);
      if (error) {
        throw new InternalServerErrorException('Unable to update platform test.');
      }
    }

    const { data: updatedTest } = await this.db
      .from('tests')
      .select('id, name, test_type, curriculum_id, is_active')
      .eq('id', testId)
      .is('school_id', null)
      .maybeSingle();

    if (updatedTest?.is_active) {
      this.notifications
        .notifyPlatformTestPublished({
          testId: updatedTest.id,
          testName: updatedTest.name,
          testType: updatedTest.test_type,
          curriculumId: updatedTest.curriculum_id,
        })
        .catch(() => {});
    }

    return { id: testId, updated: true };
  }

  async deletePlatformTest(token: string, testId: string) {
    await this.requireSuperAdmin(token);

    const { data: existing } = await this.db
      .from('tests')
      .select('id, school_id')
      .eq('id', testId)
      .maybeSingle();

    if (!existing || existing.school_id !== null) {
      throw new NotFoundException('Platform test not found.');
    }

    const { error } = await this.db
      .from('tests')
      .delete()
      .eq('id', testId)
      .is('school_id', null);

    if (error) {
      throw new InternalServerErrorException('Unable to delete platform test.');
    }

    return { deleted: true };
  }

  // ------------------------------------------------------------------
  // INDIVIDUAL LEARNER SUBSCRIPTIONS, PLANS & FREE DEV EXAMPLE ACCOUNT
  // ------------------------------------------------------------------

  async listIndividualSubscriptions(token: string) {
    await this.requireSuperAdmin(token);

    const { data: studentRole } = await this.db
      .from('roles')
      .select('id')
      .eq('name', 'STUDENT')
      .maybeSingle();

    const [roleRowsRes, schoolStudentsRes, profilesRes, plansRes, usersPageRes] =
      await Promise.all([
        studentRole?.id
          ? this.db
              .from('user_roles')
              .select('user_id')
              .eq('role_id', studentRole.id)
          : Promise.resolve({ data: [] as any[] }),
        this.db.from('school_students').select('linked_user_id'),
        this.db
          .from('student_profiles')
          .select(
            'user_id, preparation_path, demo_tests_used, demo_tests_limit, is_free_dev_account, subscription_status, subscription_plan_code, subscription_starts_at, subscription_ends_at',
          ),
        this.db.from('individual_plans').select('*').order('sort_order'),
        this.db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      ]);

    const linkedIds = new Set(
      (schoolStudentsRes.data ?? [])
        .map((r: any) => r.linked_user_id)
        .filter(Boolean),
    );
    const individualIds: string[] = (roleRowsRes.data ?? [])
      .map((r: any) => r.user_id)
      .filter((uid: string) => !linkedIds.has(uid));

    const userMap = this.buildUserMap(usersPageRes.data?.users);
    const spMap = new Map<string, any>(
      (profilesRes.data ?? []).map((p: any) => [p.user_id, p] as [string, any]),
    );

    const learners = individualIds
      .map((uid: string) => {
        const u = userMap.get(uid);
        const sp = spMap.get(uid);
        return {
          userId: uid,
          fullName:
            u?.user_metadata?.full_name ??
            u?.email?.split('@')[0] ??
            'Student',
          email: u?.email ?? null,
          preparationPath: sp?.preparation_path ?? null,
          demoTestsUsed: Number(sp?.demo_tests_used ?? 0),
          demoTestsLimit: Number(sp?.demo_tests_limit ?? 3),
          isFreeDevAccount: Boolean(sp?.is_free_dev_account),
          subscriptionStatus: sp?.subscription_status ?? 'DEMO_ONLY',
          planCode: sp?.subscription_plan_code ?? null,
          subscriptionEndsAt: sp?.subscription_ends_at ?? null,
          createdAt: u?.created_at ?? null,
        };
      })
      .sort((a, b) =>
        String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')),
      );

    return {
      plans: plansRes.data ?? [],
      learners,
    };
  }

  async updateIndividualSubscription(
    token: string,
    userId: string,
    body: {
      is_free_dev_account?: boolean;
      subscription_status?: 'DEMO_ONLY' | 'PENDING_PAYMENT' | 'ACTIVE' | 'EXPIRED';
      plan_code?: string | null;
      duration_days?: number;
      demo_tests_used?: number;
      demo_tests_limit?: number;
    },
  ) {
    await this.requireSuperAdmin(token);

    const { data: schoolLink } = await this.db
      .from('school_students')
      .select('id')
      .eq('linked_user_id', userId)
      .limit(1)
      .maybeSingle();

    if (schoolLink) {
      throw new BadRequestException(
        'This student belongs to a school and is managed under school subscriptions.',
      );
    }

    const update: Record<string, any> = {};
    if (body.is_free_dev_account !== undefined) {
      update.is_free_dev_account = Boolean(body.is_free_dev_account);
    }
    if (body.subscription_status !== undefined) {
      update.subscription_status = body.subscription_status;
      if (body.subscription_status === 'ACTIVE') {
        const days = Math.max(1, Number(body.duration_days ?? 365));
        update.subscription_starts_at = new Date().toISOString();
        update.subscription_ends_at = new Date(
          Date.now() + days * 86_400_000,
        ).toISOString();
      } else if (body.subscription_status === 'DEMO_ONLY') {
        update.subscription_starts_at = null;
        update.subscription_ends_at = null;
      }
    }
    if (body.plan_code !== undefined) {
      update.subscription_plan_code = body.plan_code;
    }
    if (body.demo_tests_used !== undefined) {
      update.demo_tests_used = Math.max(0, Math.round(body.demo_tests_used));
    }
    if (body.demo_tests_limit !== undefined) {
      update.demo_tests_limit = Math.max(0, Math.round(body.demo_tests_limit));
    }

    const { data, error } = await this.db
      .from('student_profiles')
      .upsert({ user_id: userId, ...update }, { onConflict: 'user_id' })
      .select('*')
      .single();

    if (error) {
      throw new InternalServerErrorException(
        `Unable to update individual subscription: ${error.message}`,
      );
    }

    if (body.is_free_dev_account === true || body.subscription_status === 'ACTIVE') {
      this.notifications
        .notifyUsers({
          userIds: [userId],
          roleTarget: 'INDIVIDUAL_STUDENT',
          category: 'SUBSCRIPTION_UPDATE',
          title: 'Full Platform Access Activated',
          body: 'Your Prayas Prep plan is active. Unlimited practice, mock tests, and achievement badges are now unlocked!',
          actionUrl: '/dashboard',
        })
        .catch(() => {});
    }

    return data;
  }

  async updateIndividualPlan(
    token: string,
    id: string,
    body: {
      name?: string;
      description?: string;
      duration_days?: number;
      price_inr?: number | null;
      badge_text?: string | null;
      is_active?: boolean;
    },
  ) {
    await this.requireSuperAdmin(token);

    const update: Record<string, any> = { updated_at: new Date().toISOString() };
    if (body.name !== undefined) update.name = body.name.trim();
    if (body.description !== undefined)
      update.description = body.description.trim() || null;
    if (body.duration_days !== undefined) {
      update.duration_days = Math.max(1, Math.round(Number(body.duration_days)));
    }
    if (body.price_inr !== undefined) update.price_inr = body.price_inr;
    if (body.badge_text !== undefined) update.badge_text = body.badge_text;
    if (body.is_active !== undefined) update.is_active = Boolean(body.is_active);

    const { data, error } = await this.db
      .from('individual_plans')
      .update(update)
      .eq('id', id)
      .select('*')
      .maybeSingle();

    if (error || !data) throw new NotFoundException('Plan not found.');
    return data;
  }
}
