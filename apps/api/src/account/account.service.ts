import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { SupabaseAdminService } from '../common/supabase-admin.service';

@Injectable()
export class AccountService {
  constructor(private readonly supa: SupabaseAdminService) {}

  private get db() {
    return this.supa.db;
  }

  async getMyAccount(token: string) {
    const auth = await this.supa.authenticate(token);

    const [userRes, prefRes] = await Promise.all([
      this.db.auth.admin.getUserById(auth.userId),
      this.db
        .from('user_preferences')
        .select('phone, bio, preferences, updated_at')
        .eq('user_id', auth.userId)
        .maybeSingle(),
    ]);

    const user = userRes.data?.user;
    const prefRow = prefRes.error ? null : prefRes.data;

    let schoolContext: any = null;
    if (auth.roles.includes('SCHOOL_ADMIN') && auth.schoolId) {
      const [schoolRes, subRes, studentCountRes] = await Promise.all([
        this.db
          .from('schools')
          .select(
            'id, name, code, status, city, state, contact_email, contact_phone, settings',
          )
          .eq('id', auth.schoolId)
          .maybeSingle(),
        this.db
          .from('school_subscriptions')
          .select('*')
          .eq('school_id', auth.schoolId)
          .maybeSingle(),
        this.db
          .from('school_students')
          .select('id', { count: 'exact', head: true })
          .eq('school_id', auth.schoolId)
          .eq('status', 'ACTIVE'),
      ]);

      schoolContext = {
        school: schoolRes.data ?? null,
        subscription: subRes.error ? null : subRes.data ?? null,
        activeStudents: studentCountRes.count ?? 0,
      };
    }

    let studentContext: any = null;
    if (auth.roles.includes('STUDENT')) {
      const [spRes, ssRes] = await Promise.all([
        this.db
          .from('student_profiles')
          .select(
            'preparation_path, grade_id, onboarding_completed, grades(id, name, code)',
          )
          .eq('user_id', auth.userId)
          .maybeSingle(),
        this.db
          .from('school_students')
          .select(
            'id, full_name, roll_number, class_name, section, status, schools(name, code, city)',
          )
          .eq('linked_user_id', auth.userId)
          .maybeSingle(),
      ]);

      studentContext = {
        studentProfile: spRes.data ?? null,
        schoolStudent: ssRes.data ?? null,
      };
    }

    return {
      userId: auth.userId,
      email: auth.email,
      roles: auth.roles,
      fullName:
        studentContext?.schoolStudent?.full_name ??
        user?.user_metadata?.full_name ??
        auth.email?.split('@')[0] ??
        'User',
      phone: prefRow?.phone ?? user?.user_metadata?.phone ?? '',
      bio: prefRow?.bio ?? '',
      preferences: prefRow?.preferences ?? {},
      createdAt: user?.created_at ?? null,
      lastSignInAt: user?.last_sign_in_at ?? null,
      schoolContext,
      studentContext,
    };
  }

  async updateMyProfile(
    token: string,
    body: {
      fullName?: string;
      phone?: string;
      bio?: string;
      schoolProfile?: {
        contact_email?: string;
        contact_phone?: string;
        city?: string;
        state?: string;
      };
    },
  ) {
    const auth = await this.supa.authenticate(token);

    if (body.fullName !== undefined && !body.fullName.trim()) {
      throw new BadRequestException('Full name cannot be empty.');
    }

    const { data: userRes } = await this.db.auth.admin.getUserById(auth.userId);
    const existingMeta = userRes?.user?.user_metadata ?? {};

    const nextMeta = {
      ...existingMeta,
      ...(body.fullName !== undefined ? { full_name: body.fullName.trim() } : {}),
      ...(body.phone !== undefined ? { phone: body.phone.trim() } : {}),
    };

    const { error: authErr } = await this.db.auth.admin.updateUserById(
      auth.userId,
      { user_metadata: nextMeta },
    );

    if (authErr) {
      throw new InternalServerErrorException('Unable to update user profile.');
    }

    const prefPayload: Record<string, any> = {
      user_id: auth.userId,
      updated_at: new Date().toISOString(),
    };
    if (body.phone !== undefined) prefPayload.phone = body.phone.trim() || null;
    if (body.bio !== undefined) prefPayload.bio = body.bio.trim() || null;

    const { error: prefErr } = await this.db
      .from('user_preferences')
      .upsert(prefPayload, { onConflict: 'user_id' });

    if (prefErr && prefErr.code !== '42P01') {
      throw new InternalServerErrorException('Unable to save profile details.');
    }

    if (
      body.schoolProfile &&
      auth.roles.includes('SCHOOL_ADMIN') &&
      auth.schoolId
    ) {
      const schoolUpdate: Record<string, any> = {};
      if (body.schoolProfile.contact_email !== undefined) {
        schoolUpdate.contact_email =
          body.schoolProfile.contact_email.trim() || null;
      }
      if (body.schoolProfile.contact_phone !== undefined) {
        schoolUpdate.contact_phone =
          body.schoolProfile.contact_phone.trim() || null;
      }
      if (body.schoolProfile.city !== undefined) {
        schoolUpdate.city = body.schoolProfile.city.trim() || null;
      }
      if (body.schoolProfile.state !== undefined) {
        schoolUpdate.state = body.schoolProfile.state.trim() || null;
      }

      if (Object.keys(schoolUpdate).length > 0) {
        const { error: schoolErr } = await this.db
          .from('schools')
          .update(schoolUpdate)
          .eq('id', auth.schoolId);

        if (schoolErr) {
          throw new InternalServerErrorException(
            'Unable to update school contact details.',
          );
        }
      }
    }

    return { updated: true };
  }

  async updateMySettings(
    token: string,
    body: {
      preferences?: Record<string, unknown>;
      schoolSettings?: Record<string, unknown>;
    },
  ) {
    const auth = await this.supa.authenticate(token);

    if (body.preferences) {
      const { data: existing } = await this.db
        .from('user_preferences')
        .select('preferences')
        .eq('user_id', auth.userId)
        .maybeSingle();

      const merged = {
        ...(existing?.preferences ?? {}),
        ...body.preferences,
      };

      const { error } = await this.db.from('user_preferences').upsert(
        {
          user_id: auth.userId,
          preferences: merged,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' },
      );

      if (error) {
        throw new InternalServerErrorException(
          `Unable to save user settings: ${error.message}`,
        );
      }
    }

    if (
      body.schoolSettings &&
      auth.roles.includes('SCHOOL_ADMIN') &&
      auth.schoolId
    ) {
      const { data: schoolRow } = await this.db
        .from('schools')
        .select('settings')
        .eq('id', auth.schoolId)
        .maybeSingle();

      const mergedSchool = {
        ...(schoolRow?.settings ?? {}),
        ...body.schoolSettings,
      };

      const { error: schoolErr } = await this.db
        .from('schools')
        .update({ settings: mergedSchool })
        .eq('id', auth.schoolId);

      if (schoolErr) {
        throw new InternalServerErrorException(
          `Unable to save school settings: ${schoolErr.message}`,
        );
      }
    }

    return { updated: true };
  }
}
