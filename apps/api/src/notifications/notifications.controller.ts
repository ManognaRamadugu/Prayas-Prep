import { Body, Controller, Delete, Get, Headers, Param, Patch, Post, Query } from '@nestjs/common';
import { SupabaseAdminService } from '../common/supabase-admin.service';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly supa: SupabaseAdminService,
    private readonly notifications: NotificationsService,
  ) {}

  @Get('mine')
  getMine(
    @Headers('authorization') auth: string | undefined,
    @Query('limit') limit?: string,
  ) {
    return this.notifications.getMyNotifications(
      this.supa.extractToken(auth),
      limit ? Number(limit) : 30,
    );
  }

  @Patch('read-all')
  markAllRead(@Headers('authorization') auth: string | undefined) {
    return this.notifications.markAllRead(this.supa.extractToken(auth));
  }

  @Patch(':id/read')
  markRead(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
  ) {
    return this.notifications.markRead(this.supa.extractToken(auth), id);
  }

  @Post('device-token')
  registerDeviceToken(
    @Headers('authorization') auth: string | undefined,
    @Body() body: { token: string; platform?: string; deviceName?: string },
  ) {
    return this.notifications.registerDeviceToken(this.supa.extractToken(auth), body);
  }

  @Delete('device-token')
  unregisterDeviceToken(
    @Headers('authorization') auth: string | undefined,
    @Body() body: { token: string },
  ) {
    return this.notifications.unregisterDeviceToken(
      this.supa.extractToken(auth),
      body?.token ?? '',
    );
  }

  @Post('admin/send')
  adminSendBroadcast(
    @Headers('authorization') auth: string | undefined,
    @Body()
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
    return this.notifications.adminSendBroadcast(this.supa.extractToken(auth), body);
  }

  @Get('admin/recent')
  adminGetRecent(@Headers('authorization') auth: string | undefined) {
    return this.notifications.adminGetRecentBroadcasts(this.supa.extractToken(auth));
  }
}
