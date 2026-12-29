import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { AuthContext, SupabaseAdminService } from '../common/supabase-admin.service';

export interface CreateNotificationInput {
  userIds: string[];
  roleTarget?: string;
  category?: string;
  title: string;
  body: string;
  actionUrl?: string | null;
  metadata?: Record<string, unknown>;
  dedupeKeyPrefix?: string | null;
  createdBy?: string | null;
  sendPush?: boolean;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(private readonly supa: SupabaseAdminService) {}

  private get db() {
    return this.supa.db;
  }

  private istDateKey(date = new Date()): string {
    // Shift UTC by +05:30 for consistent India calendar day reminders
    const shifted = new Date(date.getTime() + 5.5 * 3600_000);
    return shifted.toISOString().slice(0, 10);
  }

  async notifyUsers(input: CreateNotificationInput): Promise<{ sentCount: number }> {
    const uniqueUserIds = Array.from(
      new Set((input.userIds ?? []).filter((id) => typeof id === 'string' && id.trim().length > 0)),
    );

    if (uniqueUserIds.length === 0) {
      return { sentCount: 0 };
    }

    let targetUserIds = uniqueUserIds;

    if (input.dedupeKeyPrefix) {
      const dedupeKeys = uniqueUserIds.map((uid) => `${input.dedupeKeyPrefix}:${uid}`);
      const existingSet = new Set<string>();

      for (let i = 0; i < dedupeKeys.length; i += 200) {
        const chunk = dedupeKeys.slice(i, i + 200);
        const { data: existingRows } = await this.db
          .from('user_notifications')
          .select('user_id')
          .in('dedupe_key', chunk);

        for (const r of existingRows ?? []) {
          if (r.user_id) existingSet.add(r.user_id);
        }
      }

      targetUserIds = uniqueUserIds.filter((uid) => !existingSet.has(uid));
    }

    if (targetUserIds.length === 0) {
      return { sentCount: 0 };
    }

    const rows = targetUserIds.map((uid) => ({
      user_id: uid,
      role_target: input.roleTarget ?? 'ALL',
      category: input.category ?? 'GENERAL',
      title: input.title.trim(),
      body: input.body.trim(),
      action_url: input.actionUrl ?? null,
      metadata: input.metadata ?? {},
      dedupe_key: input.dedupeKeyPrefix ? `${input.dedupeKeyPrefix}:${uid}` : null,
      created_by: input.createdBy ?? null,
    }));

    let insertedCount = 0;
    const pushedUserIds: string[] = [];

    for (let i = 0; i < rows.length; i += 200) {
      const chunk = rows.slice(i, i + 200);
      const { data: inserted, error } = await this.db
        .from('user_notifications')
        .insert(chunk)
        .select('user_id');

      if (error) {
        this.logger.warn(`Failed to insert notifications batch: ${error.message}`);
        continue;
      }

      insertedCount += inserted?.length ?? chunk.length;
      for (const r of inserted ?? []) {
        if (r.user_id) pushedUserIds.push(r.user_id);
      }
    }

    if (input.sendPush !== false && pushedUserIds.length > 0) {
      await this.dispatchExpoPush(pushedUserIds, {
        title: input.title.trim(),
        body: input.body.trim(),
        data: {
          category: input.category ?? 'GENERAL',
          actionUrl: input.actionUrl ?? null,
          ...(input.metadata ?? {}),
        },
      }).catch((err) => {
        this.logger.warn(`Expo push dispatch failed: ${err?.message ?? err}`);
      });
    }

    return { sentCount: insertedCount };
  }

  private async dispatchExpoPush(
    userIds: string[],
    payload: { title: string; body: string; data?: Record<string, unknown> },
  ) {
    const tokens: string[] = [];
    for (let i = 0; i < userIds.length; i += 200) {
      const chunk = userIds.slice(i, i + 200);
      const { data: rows } = await this.db
        .from('device_push_tokens')
        .select('token')
        .in('user_id', chunk)
        .eq('is_active', true);

      for (const row of rows ?? []) {
        const t = String(row.token ?? '').trim();
        if (t.startsWith('ExponentPushToken[') || t.startsWith('ExpoPushToken[')) {
          tokens.push(t);
        }
      }
    }

    const uniqueTokens = Array.from(new Set(tokens));
    if (uniqueTokens.length === 0) return;

    const invalidTokens: string[] = [];

    for (let i = 0; i < uniqueTokens.length; i += 100) {
      const batch = uniqueTokens.slice(i, i + 100);
      const messages = batch.map((to) => ({
        to,
        sound: 'default',
        title: payload.title,
        body: payload.body,
        data: payload.data ?? {},
      }));

      try {
        const res = await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Accept-encoding': 'gzip, deflate',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(messages),
        });

        if (!res.ok) continue;
        const json: any = await res.json().catch(() => null);
        const tickets: any[] = Array.isArray(json?.data) ? json.data : [];
        tickets.forEach((ticket, idx) => {
          if (
            ticket?.status === 'error' &&
            ticket?.details?.error === 'DeviceNotRegistered' &&
            batch[idx]
          ) {
            invalidTokens.push(batch[idx]);
          }
        });
      } catch (err: any) {
        this.logger.warn(`Expo push HTTP error: ${err?.message ?? err}`);
      }
    }

    if (invalidTokens.length > 0) {
      await this.db
        .from('device_push_tokens')
        .update({ is_active: false })
        .in('token', invalidTokens);
    }
  }

  async notifySchoolAdmins(
    schoolId: string,
    payload: Omit<CreateNotificationInput, 'userIds' | 'roleTarget'>,
  ) {
    const { data: memberships } = await this.db
      .from('school_memberships')
      .select('user_id')
      .eq('school_id', schoolId)
      .eq('membership_role', 'SCHOOL_ADMIN')
      .eq('status', 'ACTIVE');

    const adminIds = (memberships ?? []).map((m: any) => m.user_id).filter(Boolean);
    if (adminIds.length === 0) return { sentCount: 0 };

    return this.notifyUsers({
      ...payload,
      userIds: adminIds,
      roleTarget: 'SCHOOL_ADMIN',
    });
  }

  async notifySchoolTestPublished(params: {
    testId: string;
    testName: string;
    testType: string;
    schoolId: string;
    assignments: Array<{ class_name: string; section?: string }>;
  }) {
    if (!params.assignments || params.assignments.length === 0) {
      return { sentCount: 0 };
    }

    const { data: students } = await this.db
      .from('school_students')
      .select('linked_user_id, class_name, section')
      .eq('school_id', params.schoolId)
      .eq('status', 'ACTIVE')
      .not('linked_user_id', 'is', null);

    const matchingUserIds: string[] = [];
    for (const st of students ?? []) {
      if (!st.linked_user_id) continue;
      const stClass = String(st.class_name ?? '').trim().toLowerCase();
      const stSection = String(st.section ?? '').trim().toUpperCase();
      const matches = params.assignments.some((a) => {
        const aClass = String(a.class_name ?? '').trim().toLowerCase();
        const aSection = String(a.section ?? 'ALL').trim().toUpperCase();
        return aClass === stClass && (aSection === 'ALL' || aSection === stSection);
      });
      if (matches) {
        matchingUserIds.push(st.linked_user_id);
      }
    }

    if (matchingUserIds.length === 0) return { sentCount: 0 };

    return this.notifyUsers({
      userIds: matchingUserIds,
      roleTarget: 'SCHOOL_STUDENT',
      category: 'TEST_ASSIGNED',
      title: `New ${params.testType} Test Assigned`,
      body: `"${params.testName}" has been published for your class. Open Practice & Tests to attempt it.`,
      actionUrl: `/tests/${params.testId}`,
      metadata: { testId: params.testId, testType: params.testType },
      dedupeKeyPrefix: `school-test-pub:${params.testId}`,
    });
  }

  async notifyPlatformTestPublished(params: {
    testId: string;
    testName: string;
    testType: string;
    curriculumId: string;
  }) {
    // Resolve exam code for the curriculum so we target individual learners preparing for this exam
    const { data: curr } = await this.db
      .from('curricula')
      .select('exams(code, name)')
      .eq('id', params.curriculumId)
      .maybeSingle();

    const examObj = Array.isArray((curr as any)?.exams)
      ? (curr as any).exams[0]
      : (curr as any)?.exams;
    const examCode = examObj?.code ? String(examObj.code).toUpperCase() : null;

    const userIds = await this.getIndividualLearnerUserIds(examCode);
    if (userIds.length === 0) return { sentCount: 0 };

    return this.notifyUsers({
      userIds,
      roleTarget: 'INDIVIDUAL_STUDENT',
      category: 'MOCK_TEST',
      title: `New ${examObj?.name ?? 'Exam'} Test Available`,
      body: `"${params.testName}" (${params.testType}) is now live. Test your readiness today!`,
      actionUrl: `/tests/${params.testId}`,
      metadata: { testId: params.testId, examCode },
      dedupeKeyPrefix: `platform-test-pub:${params.testId}`,
    });
  }

  private async getIndividualLearnerUserIds(examCode?: string | null): Promise<string[]> {
    const [studentRoleRes, schoolStudentsRes, profilesRes] = await Promise.all([
      this.db.from('roles').select('id').eq('name', 'STUDENT').maybeSingle(),
      this.db
        .from('school_students')
        .select('linked_user_id')
        .not('linked_user_id', 'is', null),
      this.db.from('student_profiles').select('user_id, preparation_path'),
    ]);

    const roleId = studentRoleRes.data?.id;
    if (!roleId) return [];

    const { data: roleRows } = await this.db
      .from('user_roles')
      .select('user_id')
      .eq('role_id', roleId);

    const schoolLinked = new Set(
      (schoolStudentsRes.data ?? []).map((r: any) => r.linked_user_id).filter(Boolean),
    );
    const profilePath = new Map<string, string>(
      (profilesRes.data ?? []).map((p: any) => [
        p.user_id,
        String(p.preparation_path ?? '').toUpperCase(),
      ]),
    );

    return (roleRows ?? [])
      .map((r: any) => r.user_id)
      .filter((uid: string) => {
        if (!uid || schoolLinked.has(uid)) return false;
        if (!examCode) return true;
        const path = profilePath.get(uid);
        return !path || path === examCode;
      });
  }

  private async ensureSmartNotifications(auth: AuthContext) {
    const todayKey = this.istDateKey();

    if (auth.roles.includes('SCHOOL_ADMIN') && auth.schoolId) {
      const [subRes, activeStudentsRes] = await Promise.all([
        this.db
          .from('school_subscriptions')
          .select('plan_name, status, max_students, ends_at')
          .eq('school_id', auth.schoolId)
          .maybeSingle(),
        this.db
          .from('school_students')
          .select('id', { count: 'exact', head: true })
          .eq('school_id', auth.schoolId)
          .eq('status', 'ACTIVE'),
      ]);

      const sub = subRes.data;
      if (sub) {
        if (sub.ends_at) {
          const endMs = new Date(sub.ends_at).getTime();
          const daysLeft = Math.ceil((endMs - Date.now()) / 86_400_000);
          const endSlice = String(sub.ends_at).slice(0, 10);
          if (daysLeft <= 14 && daysLeft >= -7) {
            const title =
              daysLeft < 0
                ? 'School Subscription Expired'
                : `School Plan Expiring in ${Math.max(1, daysLeft)} Day${daysLeft === 1 ? '' : 's'}`;
            const body =
              daysLeft < 0
                ? `Your school's ${sub.plan_name} plan expired on ${endSlice}. Contact platform support to renew access.`
                : `Your school's ${sub.plan_name} plan ends on ${endSlice}. Renew early to avoid student access interruption.`;

            await this.notifyUsers({
              userIds: [auth.userId],
              roleTarget: 'SCHOOL_ADMIN',
              category: 'SUBSCRIPTION_ALERT',
              title,
              body,
              actionUrl: '/school-admin/settings',
              dedupeKeyPrefix: `school-sub-expiry:${auth.schoolId}:${endSlice}:${daysLeft < 0 ? 'exp' : 'soon'}`,
              sendPush: false,
            });
          }
        }

        const maxStudents = Number(sub.max_students ?? 0);
        const activeCount = Number(activeStudentsRes.count ?? 0);
        if (maxStudents > 0 && activeCount / maxStudents >= 0.85) {
          const monthKey = todayKey.slice(0, 7);
          const pct = Math.min(100, Math.round((activeCount / maxStudents) * 100));
          await this.notifyUsers({
            userIds: [auth.userId],
            roleTarget: 'SCHOOL_ADMIN',
            category: 'CAPACITY_ALERT',
            title: `Student Seat Capacity at ${pct}%`,
            body: `Your school has ${activeCount} of ${maxStudents} active student seats used. Request a plan upgrade if enrolling more batches.`,
            actionUrl: '/school-admin/students',
            dedupeKeyPrefix: `school-seat-warn:${auth.schoolId}:${monthKey}`,
            sendPush: false,
          });
        }
      }
      return;
    }

    if (auth.roles.includes('STUDENT')) {
      const access = await this.supa.getStudentAccessState(auth.userId);
      if (access.isSchoolStudent) return;

      if (access.accessType === 'DEMO_ONLY' && access.demoTestsRemaining === 0) {
        await this.notifyUsers({
          userIds: [auth.userId],
          roleTarget: 'INDIVIDUAL_STUDENT',
          category: 'SUBSCRIPTION_ALERT',
          title: 'Demo Quota Completed',
          body: `You have completed all ${access.demoTestsLimit} free demo tests. Upgrade your plan to unlock unlimited practice, tests, and achievement badges.`,
          actionUrl: '/dashboard',
          dedupeKeyPrefix: 'demo-limit-reached',
          sendPush: false,
        });
      }

      if (access.hasFullAccess) {
        const { data: latestAttempt } = await this.db
          .from('attempts')
          .select('submitted_at')
          .eq('student_id', auth.userId)
          .eq('status', 'SUBMITTED')
          .not('submitted_at', 'is', null)
          .order('submitted_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (latestAttempt?.submitted_at) {
          const lastKey = this.istDateKey(new Date(latestAttempt.submitted_at));
          const yesterdayKey = this.istDateKey(new Date(Date.now() - 86_400_000));
          if (lastKey === yesterdayKey) {
            await this.notifyUsers({
              userIds: [auth.userId],
              roleTarget: 'INDIVIDUAL_STUDENT',
              category: 'STREAK_REMINDER',
              title: 'Keep Your Study Streak Alive!',
              body: 'Complete one quick practice session or test today to continue building your weekly consistency badge.',
              actionUrl: '/practice',
              dedupeKeyPrefix: `streak-risk:${todayKey}`,
              sendPush: false,
            });
          }
        }
      }
    }
  }

  async getMyNotifications(token: string, limitRaw?: number) {
    const auth = await this.supa.authenticate(token);
    const limit = Math.min(100, Math.max(5, Number(limitRaw ?? 30) || 30));

    await this.ensureSmartNotifications(auth).catch((err) => {
      this.logger.warn(`Smart notification generation skipped: ${err?.message ?? err}`);
    });

    const [itemsRes, unreadRes] = await Promise.all([
      this.db
        .from('user_notifications')
        .select('id, role_target, category, title, body, action_url, metadata, is_read, read_at, created_at')
        .eq('user_id', auth.userId)
        .order('created_at', { ascending: false })
        .limit(limit),
      this.db
        .from('user_notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', auth.userId)
        .eq('is_read', false),
    ]);

    if (itemsRes.error) {
      throw new InternalServerErrorException('Unable to load notifications.');
    }

    return {
      unreadCount: unreadRes.count ?? 0,
      notifications: itemsRes.data ?? [],
    };
  }

  async markRead(token: string, notificationId: string) {
    const auth = await this.supa.authenticate(token);

    const { data, error } = await this.db
      .from('user_notifications')
      .update({
        is_read: true,
        read_at: new Date().toISOString(),
      })
      .eq('id', notificationId)
      .eq('user_id', auth.userId)
      .select('id, is_read, read_at')
      .maybeSingle();

    if (error) {
      throw new InternalServerErrorException('Unable to update notification.');
    }
    if (!data) {
      throw new NotFoundException('Notification not found.');
    }

    return data;
  }

  async markAllRead(token: string) {
    const auth = await this.supa.authenticate(token);

    const { error } = await this.db
      .from('user_notifications')
      .update({
        is_read: true,
        read_at: new Date().toISOString(),
      })
      .eq('user_id', auth.userId)
      .eq('is_read', false);

    if (error) {
      throw new InternalServerErrorException('Unable to mark notifications as read.');
    }

    return { updated: true };
  }

  async registerDeviceToken(
    token: string,
    body: { token: string; platform?: string; deviceName?: string },
  ) {
    const auth = await this.supa.authenticate(token);
    const pushToken = body.token?.trim();
    if (!pushToken) {
      throw new BadRequestException('Push token is required.');
    }

    const { error } = await this.db.from('device_push_tokens').upsert(
      {
        user_id: auth.userId,
        token: pushToken,
        platform: body.platform?.trim() || 'expo',
        device_name: body.deviceName?.trim() || null,
        is_active: true,
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,token' },
    );

    if (error) {
      throw new InternalServerErrorException('Unable to register push token.');
    }

    return { registered: true };
  }

  async unregisterDeviceToken(token: string, pushToken: string) {
    const auth = await this.supa.authenticate(token);
    if (!pushToken?.trim()) return { removed: true };

    await this.db
      .from('device_push_tokens')
      .update({ is_active: false })
      .eq('user_id', auth.userId)
      .eq('token', pushToken.trim());

    return { removed: true };
  }

  async adminSendBroadcast(
    token: string,
    body: {
      audience:
        | 'ALL_USERS'
        | 'INDIVIDUAL_STUDENTS'
        | 'SCHOOL_STUDENTS'
        | 'SCHOOL_ADMINS'
        | 'SPECIFIC_USER';
      title: string;
      body: string;
      category?: string;
      actionUrl?: string;
      schoolId?: string;
      examCode?: string;
      targetEmail?: string;
    },
  ) {
    const auth = await this.supa.authenticate(token, ['SUPER_ADMIN']);

    const title = body.title?.trim();
    const messageBody = body.body?.trim();
    if (!title || !messageBody) {
      throw new BadRequestException('Notification title and message are required.');
    }

    let targetUserIds: string[] = [];
    let roleTarget = 'ALL';

    if (body.audience === 'INDIVIDUAL_STUDENTS') {
      roleTarget = 'INDIVIDUAL_STUDENT';
      targetUserIds = await this.getIndividualLearnerUserIds(
        body.examCode?.trim() ? body.examCode.trim().toUpperCase() : null,
      );
    } else if (body.audience === 'SCHOOL_STUDENTS') {
      roleTarget = 'SCHOOL_STUDENT';
      let query = this.db
        .from('school_students')
        .select('linked_user_id')
        .eq('status', 'ACTIVE')
        .not('linked_user_id', 'is', null);
      if (body.schoolId?.trim()) {
        query = query.eq('school_id', body.schoolId.trim());
      }
      const { data: rows } = await query;
      targetUserIds = (rows ?? []).map((r: any) => r.linked_user_id).filter(Boolean);
    } else if (body.audience === 'SCHOOL_ADMINS') {
      roleTarget = 'SCHOOL_ADMIN';
      let query = this.db
        .from('school_memberships')
        .select('user_id')
        .eq('membership_role', 'SCHOOL_ADMIN')
        .eq('status', 'ACTIVE');
      if (body.schoolId?.trim()) {
        query = query.eq('school_id', body.schoolId.trim());
      }
      const { data: rows } = await query;
      targetUserIds = (rows ?? []).map((r: any) => r.user_id).filter(Boolean);
    } else if (body.audience === 'SPECIFIC_USER') {
      const email = body.targetEmail?.trim().toLowerCase();
      if (!email) {
        throw new BadRequestException('Target email is required for single-user notifications.');
      }
      const { data: usersPage } = await this.db.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });
      const matched = (usersPage?.users ?? []).find(
        (u: any) => String(u.email ?? '').toLowerCase() === email,
      );
      if (!matched) {
        throw new NotFoundException(`No user found with email ${email}.`);
      }
      targetUserIds = [matched.id];
      roleTarget = 'DIRECT';
    } else {
      // ALL_USERS
      roleTarget = 'ALL';
      const { data: roleRows } = await this.db.from('user_roles').select('user_id');
      targetUserIds = (roleRows ?? []).map((r: any) => r.user_id).filter(Boolean);
    }

    if (targetUserIds.length === 0) {
      throw new BadRequestException('No active recipients matched the selected audience.');
    }

    const res = await this.notifyUsers({
      userIds: targetUserIds,
      roleTarget,
      category: body.category?.trim() || 'ANNOUNCEMENT',
      title,
      body: messageBody,
      actionUrl: body.actionUrl?.trim() || null,
      metadata: {
        audience: body.audience,
        schoolId: body.schoolId || null,
        examCode: body.examCode || null,
      },
      createdBy: auth.userId,
    });

    return {
      sentCount: res.sentCount,
      audience: body.audience,
    };
  }

  async adminGetRecentBroadcasts(token: string) {
    await this.supa.authenticate(token, ['SUPER_ADMIN']);

    const { data, error } = await this.db
      .from('user_notifications')
      .select('id, role_target, category, title, body, action_url, metadata, is_read, created_at')
      .not('created_by', 'is', null)
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) {
      throw new InternalServerErrorException('Unable to load notification history.');
    }

    const grouped = new Map<
      string,
      {
        key: string;
        title: string;
        body: string;
        category: string;
        role_target: string;
        action_url: string | null;
        created_at: string;
        recipientCount: number;
        readCount: number;
      }
    >();

    for (const row of data ?? []) {
      const minuteBucket = String(row.created_at ?? '').slice(0, 16);
      const key = `${minuteBucket}::${row.role_target}::${row.title}`;
      const existing = grouped.get(key) ?? {
        key,
        title: row.title,
        body: row.body,
        category: row.category,
        role_target: row.role_target,
        action_url: row.action_url,
        created_at: row.created_at,
        recipientCount: 0,
        readCount: 0,
      };
      existing.recipientCount += 1;
      if (row.is_read) existing.readCount += 1;
      grouped.set(key, existing);
    }

    return Array.from(grouped.values()).slice(0, 30);
  }
}
