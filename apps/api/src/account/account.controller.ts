import { Body, Controller, Get, Headers, Patch, Post, Query } from '@nestjs/common';
import { SupabaseAdminService } from '../common/supabase-admin.service';
import { AccountService } from './account.service';

@Controller('account')
export class AccountController {
  constructor(
    private readonly account: AccountService,
    private readonly supa: SupabaseAdminService,
  ) {}

  @Get('me')
  getMe(@Headers('authorization') auth?: string) {
    return this.account.getMyAccount(this.supa.extractToken(auth));
  }

  @Patch('profile')
  updateProfile(
    @Headers('authorization') auth: string | undefined,
    @Body() body: any,
  ) {
    return this.account.updateMyProfile(this.supa.extractToken(auth), body);
  }

  @Patch('settings')
  updateSettings(
    @Headers('authorization') auth: string | undefined,
    @Body() body: any,
  ) {
    return this.account.updateMySettings(this.supa.extractToken(auth), body);
  }

  @Get('super-admin-2fa/status')
  getSuperAdmin2faStatus(@Headers('authorization') auth?: string) {
    return this.account.getSuperAdmin2faStatus(this.supa.extractToken(auth));
  }

  @Post('super-admin-2fa/generate-totp')
  generateSuperAdminTotp(@Headers('authorization') auth?: string) {
    return this.account.generateSuperAdminTotp(this.supa.extractToken(auth));
  }

  @Post('super-admin-2fa/setup')
  setupSuperAdmin2fa(
    @Headers('authorization') auth: string | undefined,
    @Body()
    body: {
      pin?: string;
      totpSecret?: string;
      totpCode?: string;
      currentCode?: string;
    },
  ) {
    return this.account.setupSuperAdmin2fa(this.supa.extractToken(auth), body);
  }

  @Post('super-admin-2fa/verify')
  verifySuperAdmin2fa(
    @Headers('authorization') auth: string | undefined,
    @Body() body: { code: string },
  ) {
    return this.account.verifySuperAdmin2fa(this.supa.extractToken(auth), body?.code);
  }

  @Get('super-admin-2fa/check-token')
  checkSuperAdmin2faToken(
    @Headers('authorization') auth: string | undefined,
    @Query('token') assertionToken?: string,
  ) {
    return this.account.checkSuperAdmin2faToken(
      this.supa.extractToken(auth),
      assertionToken,
    );
  }
}
