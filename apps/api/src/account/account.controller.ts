import { Body, Controller, Get, Headers, Patch } from '@nestjs/common';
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
}
