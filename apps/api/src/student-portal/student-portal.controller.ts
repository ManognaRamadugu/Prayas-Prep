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

  @Post('ensure-b2c-role')
  ensureB2cRole(@Headers('authorization') auth?: string) {
    return this.studentPortal.ensureB2cStudentRole(this.supa.extractToken(auth));
  }

  @Get('profile')
  getProfile(@Headers('authorization') auth?: string) {
    return this.studentPortal.getProfile(this.supa.extractToken(auth));
  }

  @Patch('onboarding')
  completeOnboarding(
    @Headers('authorization') auth: string | undefined,
    @Body()
    body: {
      preparation_path: string;
      grade_id: string;
      demoCompleted?: boolean;
    },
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

  @Get('pyqs/catalog')
  getPyqCatalog(@Headers('authorization') auth?: string) {
    return this.studentPortal.getPyqCatalog(this.supa.extractToken(auth));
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

  @Get('public-demo/catalog')
  getPublicDemoCatalog() {
    return this.studentPortal.getPublicDemoCatalog();
  }

  @Post('public-demo/start')
  startPublicDemoTest(
    @Body() body: { examCode: string; gradeId: string; limit?: number },
  ) {
    return this.studentPortal.startPublicDemoTest(body);
  }

  @Post('public-demo/evaluate')
  evaluatePublicDemoTest(
    @Body()
    body: {
      answers: Array<{
        questionId: string;
        selectedOptionId?: string;
        answerText?: string;
      }>;
    },
  ) {
    return this.studentPortal.evaluatePublicDemoTest(body);
  }

  @Post('demo-test/start')
  startAuthenticatedDemoTest(
    @Headers('authorization') auth: string | undefined,
    @Body() body: { examCode?: string; gradeId?: string; limit?: number },
  ) {
    return this.studentPortal.startAuthenticatedDemoTest(
      this.supa.extractToken(auth),
      body,
    );
  }

  @Post('demo-test/evaluate')
  evaluateAuthenticatedDemoTest(
    @Headers('authorization') auth: string | undefined,
    @Body()
    body: {
      answers: Array<{
        questionId: string;
        selectedOptionId?: string;
        answerText?: string;
      }>;
    },
  ) {
    return this.studentPortal.evaluateAuthenticatedDemoTest(
      this.supa.extractToken(auth),
      body,
    );
  }

  @Get('subscription/plans')
  getSubscriptionPlans(@Headers('authorization') auth?: string) {
    return this.studentPortal.getSubscriptionPlans(this.supa.extractToken(auth));
  }

  @Post('subscription/checkout-intent')
  createCheckoutIntent(
    @Headers('authorization') auth: string | undefined,
    @Body() body: { planCode: string; couponCode?: string },
  ) {
    return this.studentPortal.createSubscriptionCheckoutIntent(
      this.supa.extractToken(auth),
      body,
    );
  }
}
