import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { SupabaseAdminService } from '../common/supabase-admin.service';
import { RewardsService } from './rewards.service';

@Controller('rewards')
export class RewardsController {
  constructor(
    private readonly rewards: RewardsService,
    private readonly supa: SupabaseAdminService,
  ) {}

  // ---------------- B2C STUDENT WALLET ENDPOINTS ----------------

  @Get('wallet')
  getWallet(@Headers('authorization') auth?: string) {
    return this.rewards.getStudentWallet(this.supa.extractToken(auth));
  }

  @Post('badges/:badgeId/exchange')
  exchangeBadge(
    @Headers('authorization') auth: string | undefined,
    @Param('badgeId') badgeId: string,
  ) {
    return this.rewards.exchangeBadgeForCoupon(
      this.supa.extractToken(auth),
      badgeId,
    );
  }

  @Post('coupons/validate')
  validateCoupon(
    @Headers('authorization') auth: string | undefined,
    @Body() body: { code: string; planCode: string },
  ) {
    return this.rewards.validateCouponForStudent(
      this.supa.extractToken(auth),
      body,
    );
  }

  // ---------------- SUPER ADMIN MANAGEMENT ENDPOINTS ----------------

  @Get('admin/badges')
  adminListBadges(@Headers('authorization') auth?: string) {
    return this.rewards.adminListBadges(this.supa.extractToken(auth));
  }

  @Post('admin/badges')
  adminCreateBadge(
    @Headers('authorization') auth: string | undefined,
    @Body() body: any,
  ) {
    return this.rewards.adminCreateBadge(this.supa.extractToken(auth), body);
  }

  @Patch('admin/badges/:id')
  adminUpdateBadge(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.rewards.adminUpdateBadge(
      this.supa.extractToken(auth),
      id,
      body,
    );
  }

  @Get('admin/coupons')
  adminListCoupons(@Headers('authorization') auth?: string) {
    return this.rewards.adminListCouponsAndTemplates(
      this.supa.extractToken(auth),
    );
  }

  @Post('admin/templates')
  adminCreateTemplate(
    @Headers('authorization') auth: string | undefined,
    @Body() body: any,
  ) {
    return this.rewards.adminCreateCouponTemplate(
      this.supa.extractToken(auth),
      body,
    );
  }

  @Patch('admin/templates/:id')
  adminToggleTemplate(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
    @Body() body: { is_active: boolean },
  ) {
    return this.rewards.adminToggleCouponTemplate(
      this.supa.extractToken(auth),
      id,
      Boolean(body.is_active),
    );
  }

  @Post('admin/coupons/issue')
  adminIssueCoupon(
    @Headers('authorization') auth: string | undefined,
    @Body() body: { templateId: string; studentEmail: string },
  ) {
    return this.rewards.adminIssueTemplateCouponToB2cStudent(
      this.supa.extractToken(auth),
      body,
    );
  }

  @Patch('admin/coupons/:id/revoke')
  adminRevokeCoupon(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
  ) {
    return this.rewards.adminRevokeCoupon(this.supa.extractToken(auth), id);
  }

  @Get('admin/analytics')
  adminGetAnalytics(@Headers('authorization') auth?: string) {
    return this.rewards.adminGetAnalytics(this.supa.extractToken(auth));
  }
}
