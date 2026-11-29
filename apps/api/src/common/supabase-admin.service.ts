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
}
