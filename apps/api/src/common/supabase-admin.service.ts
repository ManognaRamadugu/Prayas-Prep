import {
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

export type PlatformRole = 'SUPER_ADMIN' | 'SCHOOL_ADMIN' | 'STUDENT';

export interface AuthContext {
  userId: string;
  email: string | null;
  roles: PlatformRole[];
  schoolId: string | null;
}

export interface StudentAccessState {
  hasFullAccess: boolean;
  accessType: 'SCHOOL' | 'DEV_FREE' | 'SUBSCRIBED' | 'DEMO_ONLY';
  isSchoolStudent: boolean;
  isFreeDevAccount: boolean;
  subscriptionStatus: string;
  planCode: string | null;
  subscriptionEndsAt: string | null;
  demoTestsUsed: number;
  demoTestsLimit: number;
  demoTestsRemaining: number;
}

@Injectable()
export class SupabaseAdminService {
  readonly db: SupabaseClient;

  constructor(config: ConfigService) {
    const url = config.get<string>('SUPABASE_URL');
    const key = config.get<string>('SUPABASE_SECRET_KEY');

    if (!url || !key) {
      throw new Error(
        'Missing SUPABASE_URL or SUPABASE_SECRET_KEY in backend environment.',
      );
    }

    this.db = createClient(url, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  extractToken(header?: string): string {
    const match = header?.match(/^Bearer\s+(\S+)$/i);
    return match?.[1] ?? '';
  }

  async authenticate(
    token: string,
    allowedRoles?: PlatformRole[],
  ): Promise<AuthContext> {
    if (!token) {
      throw new UnauthorizedException('Please log in first.');
    }

    const { data: authData, error: authError } =
      await this.db.auth.getUser(token);

    if (authError || !authData.user) {
      throw new UnauthorizedException('Your login session is invalid.');
    }

    const userId = authData.user.id;

    const { data: roleRows, error: roleError } = await this.db
      .from('user_roles')
      .select('roles!inner(name)')
      .eq('user_id', userId);

    if (roleError) {
      throw new InternalServerErrorException('Unable to verify your role.');
    }

    const roles = (roleRows ?? [])
      .map((row: any) => row.roles?.name)
      .filter((name: unknown): name is PlatformRole =>
        name === 'SUPER_ADMIN' ||
        name === 'SCHOOL_ADMIN' ||
        name === 'STUDENT',
      );

    if (
      allowedRoles &&
      allowedRoles.length > 0 &&
      !allowedRoles.some((role) => roles.includes(role))
    ) {
      throw new ForbiddenException(
        `Access requires one of: ${allowedRoles.join(', ')}.`,
      );
    }

    let schoolId: string | null = null;

    if (roles.includes('SCHOOL_ADMIN') && !roles.includes('SUPER_ADMIN')) {
      const { data: memberships, error: membershipError } = await this.db
        .from('school_memberships')
        .select('school_id')
        .eq('user_id', userId)
        .eq('membership_role', 'SCHOOL_ADMIN')
        .eq('status', 'ACTIVE');

      if (membershipError) {
        throw new InternalServerErrorException(
          'Unable to verify your school membership.',
        );
      }

      if (!memberships || memberships.length !== 1) {
        throw new ForbiddenException(
          'Your account must belong to exactly one active school.',
        );
      }

      schoolId = memberships[0].school_id;
    }

    return {
      userId,
      email: authData.user.email ?? null,
      roles,
      schoolId,
    };
  }

  async getStudentAccessState(userId: string): Promise<StudentAccessState> {
    const { data: schoolRow } = await this.db
      .from('school_students')
      .select('id')
      .eq('linked_user_id', userId)
      .limit(1)
      .maybeSingle();

    if (schoolRow) {
      return {
        hasFullAccess: true,
        accessType: 'SCHOOL',
        isSchoolStudent: true,
        isFreeDevAccount: false,
        subscriptionStatus: 'SCHOOL_MANAGED',
        planCode: null,
        subscriptionEndsAt: null,
        demoTestsUsed: 0,
        demoTestsLimit: 0,
        demoTestsRemaining: 0,
      };
    }

    const { data: sp } = await this.db
      .from('student_profiles')
      .select(
        'demo_tests_used, demo_tests_limit, is_free_dev_account, subscription_status, subscription_plan_code, subscription_ends_at',
      )
      .eq('user_id', userId)
      .maybeSingle();

    const demoTestsUsed = Number(sp?.demo_tests_used ?? 0);
    const demoTestsLimit = Number(sp?.demo_tests_limit ?? 3);
    const demoTestsRemaining = Math.max(0, demoTestsLimit - demoTestsUsed);
    const isFreeDevAccount = Boolean(sp?.is_free_dev_account);
    const status = sp?.subscription_status ?? 'DEMO_ONLY';
    const endsAt = sp?.subscription_ends_at ?? null;

    if (isFreeDevAccount) {
      return {
        hasFullAccess: true,
        accessType: 'DEV_FREE',
        isSchoolStudent: false,
        isFreeDevAccount: true,
        subscriptionStatus: 'ACTIVE',
        planCode: 'DEV_FREE',
        subscriptionEndsAt: null,
        demoTestsUsed,
        demoTestsLimit,
        demoTestsRemaining,
      };
    }

    const notExpired = !endsAt || new Date(endsAt).getTime() > Date.now();
    if (status === 'ACTIVE' && notExpired) {
      return {
        hasFullAccess: true,
        accessType: 'SUBSCRIBED',
        isSchoolStudent: false,
        isFreeDevAccount: false,
        subscriptionStatus: 'ACTIVE',
        planCode: sp?.subscription_plan_code ?? null,
        subscriptionEndsAt: endsAt,
        demoTestsUsed,
        demoTestsLimit,
        demoTestsRemaining,
      };
    }

    return {
      hasFullAccess: false,
      accessType: 'DEMO_ONLY',
      isSchoolStudent: false,
      isFreeDevAccount: false,
      subscriptionStatus: status === 'ACTIVE' && !notExpired ? 'EXPIRED' : status,
      planCode: sp?.subscription_plan_code ?? null,
      subscriptionEndsAt: endsAt,
      demoTestsUsed,
      demoTestsLimit,
      demoTestsRemaining,
    };
  }
}
