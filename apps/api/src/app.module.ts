
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { AppController } from './app.controller';
import { AppService } from './app.service';
import { CommonModule } from './common/common.module';
import { StudentAccountsModule } from './student-accounts/student-accounts.module';
import { CmsModule } from './cms/cms.module';
import { PracticeAttemptsModule } from './practice-attempts/practice-attempts.module';
import { PlatformModule } from './platform/platform.module';
import { SchoolPortalModule } from './school-portal/school-portal.module';
import { StudentPortalModule } from './student-portal/student-portal.module';
import { AccountModule } from './account/account.module';
import { RewardsModule } from './rewards/rewards.module';
import { NotificationsModule } from './notifications/notifications.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    CommonModule,
    NotificationsModule,
    StudentAccountsModule,
    CmsModule,
    PracticeAttemptsModule,
    PlatformModule,
    SchoolPortalModule,
    StudentPortalModule,
    AccountModule,
    RewardsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
