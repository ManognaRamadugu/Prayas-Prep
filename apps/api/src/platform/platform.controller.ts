import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { SupabaseAdminService } from '../common/supabase-admin.service';
import { PlatformService } from './platform.service';

@Controller('platform')
export class PlatformController {
  constructor(
    private readonly platform: PlatformService,
    private readonly supa: SupabaseAdminService,
  ) {}

  @Get('overview')
  overview(@Headers('authorization') auth?: string) {
    return this.platform.getPlatformOverview(this.supa.extractToken(auth));
  }

  @Get('schools')
  listSchools(@Headers('authorization') auth?: string) {
    return this.platform.listSchools(this.supa.extractToken(auth));
  }

  @Post('schools')
  createSchool(
    @Headers('authorization') auth: string | undefined,
    @Body()
    body: {
      name: string;
      code: string;
      city?: string;
      state?: string;
      contact_email?: string;
      contact_phone?: string;
    },
  ) {
    return this.platform.createSchool(this.supa.extractToken(auth), body);
  }

  @Patch('schools/:id')
  updateSchool(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
    @Body()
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
    return this.platform.updateSchool(this.supa.extractToken(auth), id, body);
  }

  @Get('schools/:id/admins')
  listSchoolAdmins(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
  ) {
    return this.platform.listSchoolAdmins(this.supa.extractToken(auth), id);
  }

  @Post('schools/:id/admins')
  assignSchoolAdmin(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
    @Body() body: { email: string; full_name?: string; password?: string },
  ) {
    return this.platform.assignSchoolAdmin(
      this.supa.extractToken(auth),
      id,
      body,
    );
  }

  @Patch('schools/:id/admins/:membershipId')
  updateSchoolAdminStatus(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
    @Param('membershipId') membershipId: string,
    @Body() body: { status: 'ACTIVE' | 'INACTIVE' },
  ) {
    return this.platform.updateSchoolAdminStatus(
      this.supa.extractToken(auth),
      id,
      membershipId,
      body.status,
    );
  }

  @Get('schools/:id/exam-access')
  getSchoolExamAccess(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
  ) {
    return this.platform.getSchoolExamAccess(this.supa.extractToken(auth), id);
  }

  @Post('schools/:id/exam-access')
  addSchoolExamAccess(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
    @Body() body: { class_name: string; section: string; exam_id: string },
  ) {
    return this.platform.addSchoolExamAccess(
      this.supa.extractToken(auth),
      id,
      body,
    );
  }

  @Delete('schools/:id/exam-access/:ruleId')
  deleteSchoolExamAccess(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
    @Param('ruleId') ruleId: string,
  ) {
    return this.platform.deleteSchoolExamAccess(
      this.supa.extractToken(auth),
      id,
      ruleId,
    );
  }

  @Get('subscriptions')
  listSubscriptions(@Headers('authorization') auth?: string) {
    return this.platform.listSubscriptions(this.supa.extractToken(auth));
  }

  @Patch('subscriptions/:schoolId')
  upsertSubscription(
    @Headers('authorization') auth: string | undefined,
    @Param('schoolId') schoolId: string,
    @Body()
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
    return this.platform.upsertSubscription(
      this.supa.extractToken(auth),
      schoolId,
      body,
    );
  }
}
