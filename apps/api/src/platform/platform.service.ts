import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { SupabaseAdminService } from '../common/supabase-admin.service';

@Injectable()
export class PlatformService {
  constructor(private readonly supa: SupabaseAdminService) {}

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

    const [schoolsRes, studentsRes, questionsRes, testsRes, attemptsRes, examsRes] =
      await Promise.all([
        this.db.from('schools').select('*'),
        this.db.from('school_students').select('id, school_id, status, linked_user_id'),
        this.db.from('questions').select('*'),
        this.db.from('tests').select('*'),
        this.db.from('attempts').select('id, status, score'),
        this.db.from('exams').select('id, name, code, is_active'),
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

    return {
      summary: {
        totalSchools: schools.length,
        activeSchools: schools.filter((s: any) => s.status === 'ACTIVE').length,
        totalStudents: students.length,
        activatedStudents: students.filter((s: any) => Boolean(s.linked_user_id)).length,
        totalQuestions: questions.length,
        masterQuestions: questions.filter((q: any) => !q.school_id).length,
        publishedQuestions: questionsByStatus['PUBLISHED'] ?? 0,
        pendingReviewQuestions: questionsByStatus['PENDING_REVIEW'] ?? 0,
        totalTests: tests.length,
        totalAttempts: attempts.length,
        submittedAttempts: attempts.filter((a: any) => a.status === 'SUBMITTED').length,
        activeExams: exams.filter((e: any) => e.is_active).length,
      },
      questionsByStatus,
      questionsByDifficulty,
      schoolBreakdown,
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

    return data;
  }
}
