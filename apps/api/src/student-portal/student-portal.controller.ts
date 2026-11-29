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
import { StudentPortalService } from './student-portal.service';

@Controller('student')
export class StudentPortalController {
  constructor(
    private readonly studentPortal: StudentPortalService,
    private readonly supa: SupabaseAdminService,
  ) {}

  @Get('profile')
  getProfile(@Headers('authorization') auth?: string) {
    return this.studentPortal.getProfile(this.supa.extractToken(auth));
  }

  @Patch('onboarding')
  completeOnboarding(
    @Headers('authorization') auth: string | undefined,
    @Body() body: { preparation_path: string; grade_id: string },
  ) {
    return this.studentPortal.completeOnboarding(
      this.supa.extractToken(auth),
      body,
    );
  }

  @Get('syllabus')
  getSyllabus(@Headers('authorization') auth?: string) {
    return this.studentPortal.getSyllabus(this.supa.extractToken(auth));
  }

  @Get('tests')
  getTests(@Headers('authorization') auth?: string) {
    return this.studentPortal.getAvailableTests(this.supa.extractToken(auth));
  }

  @Post('tests/:testId/start')
  startTest(
    @Headers('authorization') auth: string | undefined,
    @Param('testId') testId: string,
  ) {
    return this.studentPortal.startTestAttempt(
      this.supa.extractToken(auth),
      testId,
    );
  }

  @Get('attempts/:attemptId/review')
  getAttemptReview(
    @Headers('authorization') auth: string | undefined,
    @Param('attemptId') attemptId: string,
  ) {
    return this.studentPortal.getAttemptReview(
      this.supa.extractToken(auth),
      attemptId,
    );
  }

  @Get('performance')
  getPerformance(@Headers('authorization') auth?: string) {
    return this.studentPortal.getPerformance(this.supa.extractToken(auth));
  }
}
