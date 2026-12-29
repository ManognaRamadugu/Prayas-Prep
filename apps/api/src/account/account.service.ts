import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';
import { SupabaseAdminService } from '../common/supabase-admin.service';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

@Injectable()
export class AccountService {
  constructor(
    private readonly supa: SupabaseAdminService,
    private readonly config: ConfigService,
  ) {}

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

  // ------------------------------------------------------------------
  // SUPER ADMIN SECOND-LEVEL AUTHENTICATION (TOTP + SECURITY PIN)
  // ------------------------------------------------------------------

  private get2faSigningSecret(): string {
    return (
      this.config.get<string>('SUPER_ADMIN_2FA_SECRET') ||
      this.config.get<string>('SUPABASE_SECRET_KEY') ||
      'prayas-prep-fallback-secret'
    );
  }

  private sign2faToken(userId: string, ttlSeconds = 8 * 3600): string {
    const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
    const payload = `${userId}.${exp}`;
    const sig = createHmac('sha256', this.get2faSigningSecret())
      .update(payload)
      .digest('hex');
    return `${payload}.${sig}`;
  }

  private verifySigned2faToken(userId: string, token?: string): boolean {
    if (!token) return false;
    const parts = token.trim().split('.');
    if (parts.length !== 3) return false;
    const [tokenUserId, expStr, sig] = parts;
    if (tokenUserId !== userId) return false;
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
      return false;
    }
    const expected = createHmac('sha256', this.get2faSigningSecret())
      .update(`${tokenUserId}.${expStr}`)
      .digest('hex');
    try {
      const a = Buffer.from(sig, 'hex');
      const b = Buffer.from(expected, 'hex');
      return a.length === b.length && timingSafeEqual(a, b);
    } catch {
      return false;
    }
  }

  private hashPin(pin: string): string {
    const salt = randomBytes(16).toString('hex');
    const derived = scryptSync(pin, salt, 32).toString('hex');
    return `${salt}:${derived}`;
  }

  private verifyPinHash(pin: string, storedHash?: string | null): boolean {
    if (!storedHash || !storedHash.includes(':')) return false;
    const [salt, hex] = storedHash.split(':');
    if (!salt || !hex) return false;
    try {
      const candidate = scryptSync(pin, salt, 32);
      const target = Buffer.from(hex, 'hex');
      return candidate.length === target.length && timingSafeEqual(candidate, target);
    } catch {
      return false;
    }
  }

  private generateBase32Secret(byteLen = 20): string {
    const bytes = randomBytes(byteLen);
    let bits = 0;
    let value = 0;
    let output = '';
    for (let i = 0; i < bytes.length; i++) {
      value = (value << 8) | bytes[i];
      bits += 8;
      while (bits >= 5) {
        output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
        bits -= 5;
      }
    }
    if (bits > 0) {
      output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
    }
    return output;
  }

  private decodeBase32(base32: string): Buffer {
    const cleaned = base32.toUpperCase().replace(/[^A-Z2-7]/g, '');
    let bits = 0;
    let value = 0;
    const bytes: number[] = [];
    for (let i = 0; i < cleaned.length; i++) {
      const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
      if (idx === -1) continue;
      value = (value << 5) | idx;
      bits += 5;
      if (bits >= 8) {
        bytes.push((value >>> (bits - 8)) & 0xff);
        bits -= 8;
      }
    }
    return Buffer.from(bytes);
  }

  private generateTotpForCounter(secret: string, counter: number): string {
    const key = this.decodeBase32(secret);
    const buf = Buffer.alloc(8);
    buf.writeBigInt64BE(BigInt(counter), 0);
    const hmac = createHmac('sha1', key).update(buf).digest();
    const offset = hmac[hmac.length - 1] & 0x0f;
    const code =
      ((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff);
    return String(code % 1_000_000).padStart(6, '0');
  }

  private verifyTotpCode(secret: string | null | undefined, code: string): boolean {
    if (!secret) return false;
    const cleaned = code.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleaned)) return false;
    const step = Math.floor(Date.now() / 1000 / 30);
    for (let delta = -1; delta <= 1; delta++) {
      if (this.generateTotpForCounter(secret, step + delta) === cleaned) {
        return true;
      }
    }
    return false;
  }

  private async logAdminSecurityEvent(
    userId: string,
    eventType: string,
    detail?: string,
  ) {
    try {
      await this.db
        .from('admin_security_logs')
        .insert({ user_id: userId, event_type: eventType, detail: detail ?? null });
    } catch {
      // Ignore audit log write failures if migration not yet applied
    }
  }

  async getSuperAdmin2faStatus(token: string) {
    const auth = await this.supa.authenticate(token, ['SUPER_ADMIN']);
    const envCodeConfigured = Boolean(
      this.config.get<string>('SUPER_ADMIN_2FA_CODE')?.trim(),
    );

    const [secRes, logsRes] = await Promise.all([
      this.db
        .from('super_admin_security')
        .select(
          'totp_enabled, pin_enabled, failed_attempts, locked_until, last_verified_at',
        )
        .eq('user_id', auth.userId)
        .maybeSingle(),
      this.db
        .from('admin_security_logs')
        .select('id, event_type, detail, created_at')
        .eq('user_id', auth.userId)
        .order('created_at', { ascending: false })
        .limit(12),
    ]);

    const migrationMissing =
      secRes.error?.code === '42P01' ||
      String(secRes.error?.message ?? '').includes('super_admin_security');

    const row = secRes.error ? null : secRes.data;
    const isConfigured = Boolean(
      row?.totp_enabled || row?.pin_enabled || envCodeConfigured,
    );

    return {
      migrationMissing,
      isConfigured,
      totpEnabled: Boolean(row?.totp_enabled),
      pinEnabled: Boolean(row?.pin_enabled),
      envCodeConfigured,
      failedAttempts: Number(row?.failed_attempts ?? 0),
      lockedUntil: row?.locked_until ?? null,
      lastVerifiedAt: row?.last_verified_at ?? null,
      recentEvents: logsRes.error ? [] : (logsRes.data ?? []),
    };
  }

  async generateSuperAdminTotp(token: string) {
    const auth = await this.supa.authenticate(token, ['SUPER_ADMIN']);
    const secret = this.generateBase32Secret(20);
    const label = encodeURIComponent(`PrayasPrep:${auth.email || 'SuperAdmin'}`);
    const otpauthUrl = `otpauth://totp/${label}?secret=${secret}&issuer=PrayasPrep`;

    return {
      secret,
      otpauthUrl,
      email: auth.email,
    };
  }

  private matchesAnyFactor(
    sec: any,
    code: string,
    envMasterCode?: string,
  ): boolean {
    const trimmed = code.trim();
    if (!trimmed) return false;
    if (envMasterCode && trimmed === envMasterCode) return true;
    if (sec?.totp_enabled && this.verifyTotpCode(sec.totp_secret, trimmed)) {
      return true;
    }
    if (sec?.pin_enabled && this.verifyPinHash(trimmed, sec.security_pin_hash)) {
      return true;
    }
    return false;
  }

  async setupSuperAdmin2fa(
    token: string,
    body: {
      pin?: string;
      totpSecret?: string;
      totpCode?: string;
      currentCode?: string;
    },
  ) {
    const auth = await this.supa.authenticate(token, ['SUPER_ADMIN']);
    const envCode = this.config.get<string>('SUPER_ADMIN_2FA_CODE')?.trim();

    const { data: existing, error: secErr } = await this.db
      .from('super_admin_security')
      .select('*')
      .eq('user_id', auth.userId)
      .maybeSingle();

    if (
      secErr?.code === '42P01' ||
      String(secErr?.message ?? '').includes('super_admin_security')
    ) {
      throw new BadRequestException(
        'Super Admin 2FA tables are missing. Run supabase/migrations/20261222120000_super_admin_2fa.sql in Supabase SQL Editor.',
      );
    }

    const alreadyConfigured = Boolean(existing?.totp_enabled || existing?.pin_enabled);
    if (alreadyConfigured) {
      if (!this.matchesAnyFactor(existing, body.currentCode ?? '', envCode)) {
        throw new ForbiddenException(
          'Enter your current Authenticator code or Security PIN before updating 2FA settings.',
        );
      }
    }

    const nextPin = body.pin?.trim();
    const nextTotpSecret = body.totpSecret?.trim().toUpperCase();
    const nextTotpCode = body.totpCode?.trim();

    if (!nextPin && !nextTotpSecret) {
      throw new BadRequestException(
        'Provide a Secondary Security PIN or verify an Authenticator App code.',
      );
    }

    const update: Record<string, any> = {
      user_id: auth.userId,
      failed_attempts: 0,
      locked_until: null,
      last_verified_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (nextPin) {
      if (nextPin.length < 4 || nextPin.length > 20) {
        throw new BadRequestException(
          'Security PIN must be between 4 and 20 characters.',
        );
      }
      update.security_pin_hash = this.hashPin(nextPin);
      update.pin_enabled = true;
    }

    if (nextTotpSecret) {
      if (!nextTotpCode || !this.verifyTotpCode(nextTotpSecret, nextTotpCode)) {
        throw new BadRequestException(
          'Invalid 6-digit Authenticator code for the provided secret. Check device clock and try again.',
        );
      }
      update.totp_secret = nextTotpSecret;
      update.totp_enabled = true;
    }

    const { error: saveErr } = await this.db
      .from('super_admin_security')
      .upsert(update, { onConflict: 'user_id' });

    if (saveErr) {
      throw new InternalServerErrorException(
        `Unable to save Super Admin 2FA configuration: ${saveErr.message}`,
      );
    }

    await this.logAdminSecurityEvent(
      auth.userId,
      alreadyConfigured ? '2FA_UPDATED' : '2FA_SETUP',
      `${update.pin_enabled ? 'PIN enabled ' : ''}${update.totp_enabled ? 'TOTP enabled' : ''}`.trim(),
    );

    const signedToken = this.sign2faToken(auth.userId);
    return {
      verified: true,
      token: signedToken,
      totpEnabled: Boolean(update.totp_enabled ?? existing?.totp_enabled),
      pinEnabled: Boolean(update.pin_enabled ?? existing?.pin_enabled),
    };
  }

  async verifySuperAdmin2fa(token: string, rawCode?: string) {
    const auth = await this.supa.authenticate(token, ['SUPER_ADMIN']);
    const code = String(rawCode ?? '').trim();
    if (!code) {
      throw new BadRequestException('Please enter your verification code or PIN.');
    }

    const envCode = this.config.get<string>('SUPER_ADMIN_2FA_CODE')?.trim();
    const { data: sec } = await this.db
      .from('super_admin_security')
      .select('*')
      .eq('user_id', auth.userId)
      .maybeSingle();

    if (sec?.locked_until && new Date(sec.locked_until).getTime() > Date.now()) {
      const minsLeft = Math.max(
        1,
        Math.ceil((new Date(sec.locked_until).getTime() - Date.now()) / 60_000),
      );
      throw new ForbiddenException(
        `Too many failed verification attempts. Try again in ${minsLeft} minute(s).`,
      );
    }

    const hasFactor = Boolean(sec?.totp_enabled || sec?.pin_enabled || envCode);
    if (!hasFactor) {
      throw new BadRequestException(
        'Second-level authentication is not set up yet for this Super Admin account.',
      );
    }

    const ok = this.matchesAnyFactor(sec, code, envCode);
    if (!ok) {
      const nextFails = Number(sec?.failed_attempts ?? 0) + 1;
      const shouldLock = nextFails >= 5;
      const lockedUntil = shouldLock
        ? new Date(Date.now() + 15 * 60_000).toISOString()
        : null;

      if (sec) {
        await this.db
          .from('super_admin_security')
          .update({
            failed_attempts: nextFails,
            locked_until: lockedUntil,
            updated_at: new Date().toISOString(),
          })
          .eq('user_id', auth.userId);
      }

      await this.logAdminSecurityEvent(
        auth.userId,
        shouldLock ? '2FA_LOCKED' : '2FA_FAILED',
        `Attempt ${nextFails}/5 failed`,
      );

      throw new UnauthorizedException(
        shouldLock
          ? '5 invalid attempts detected. Super Admin verification locked for 15 minutes.'
          : `Invalid verification code or PIN (${5 - nextFails} attempts remaining).`,
      );
    }

    if (sec) {
      await this.db
        .from('super_admin_security')
        .update({
          failed_attempts: 0,
          locked_until: null,
          last_verified_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', auth.userId);
    }

    await this.logAdminSecurityEvent(
      auth.userId,
      '2FA_VERIFIED',
      'Second-level verification succeeded',
    );

    return {
      verified: true,
      token: this.sign2faToken(auth.userId),
    };
  }

  async checkSuperAdmin2faToken(token: string, assertionToken?: string) {
    const auth = await this.supa.authenticate(token, ['SUPER_ADMIN']);
    if (!this.verifySigned2faToken(auth.userId, assertionToken)) {
      return { verified: false };
    }

    const { data: sec } = await this.db
      .from('super_admin_security')
      .select('locked_until')
      .eq('user_id', auth.userId)
      .maybeSingle();

    if (sec?.locked_until && new Date(sec.locked_until).getTime() > Date.now()) {
      return { verified: false };
    }

    return { verified: true };
  }
}
