import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { SupabaseAdminService } from '../common/supabase-admin.service';
import {
  SchoolPortalService,
  type SchoolQuestionInput,
} from './school-portal.service';

@Controller('school-admin')
export class SchoolPortalController {
  constructor(
    private readonly schoolPortal: SchoolPortalService,
    private readonly supa: SupabaseAdminService,
  ) {}

  @Get('syllabus')
  getSyllabus(@Headers('authorization') auth?: string) {
    return this.schoolPortal.getSyllabusOptions(this.supa.extractToken(auth));
  }

  @Get('questions')
  listQuestions(
    @Headers('authorization') auth: string | undefined,
    @Query('scope') scope?: 'master' | 'school' | 'all',
    @Query('examId') examId?: string,
    @Query('gradeId') gradeId?: string,
    @Query('subjectId') subjectId?: string,
    @Query('chapterId') chapterId?: string,
    @Query('topicId') topicId?: string,
    @Query('questionType') questionType?: string,
    @Query('difficulty') difficulty?: string,
    @Query('sourceType') sourceType?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.schoolPortal.listQuestions(this.supa.extractToken(auth), {
      scope,
      examId,
      gradeId,
      subjectId,
      chapterId,
      topicId,
      questionType,
      difficulty,
      sourceType,
      status,
      search,
    });
  }

  @Post('questions')
  createSchoolQuestion(
    @Headers('authorization') auth: string | undefined,
    @Body() body: SchoolQuestionInput,
  ) {
    return this.schoolPortal.createSchoolQuestion(
      this.supa.extractToken(auth),
      body,
    );
  }

  @Post('questions/bulk-import')
  bulkImportSchoolQuestions(
    @Headers('authorization') auth: string | undefined,
    @Body() body: { questions: SchoolQuestionInput[] },
  ) {
    return this.schoolPortal.bulkImportSchoolQuestions(
      this.supa.extractToken(auth),
      body?.questions,
    );
  }

  @Patch('questions/:id')
  updateSchoolQuestion(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
    @Body() body: SchoolQuestionInput,
  ) {
    return this.schoolPortal.updateSchoolQuestion(
      this.supa.extractToken(auth),
      id,
      body,
    );
  }

  @Patch('questions/:id/status')
  toggleQuestionStatus(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
    @Body() body: { is_active: boolean },
  ) {
    return this.schoolPortal.toggleSchoolQuestionStatus(
      this.supa.extractToken(auth),
      id,
      Boolean(body.is_active),
    );
  }

  @Get('tests')
  listTests(@Headers('authorization') auth?: string) {
    return this.schoolPortal.listTests(this.supa.extractToken(auth));
  }

  @Post('tests')
  createTest(
    @Headers('authorization') auth: string | undefined,
    @Body()
    body: {
      curriculum_id: string;
      name: string;
      description?: string;
      test_type: 'MOCK' | 'WEEKLY' | 'PRACTICE' | 'CHAPTER_TEST';
      duration_minutes: number;
      is_active?: boolean;
      question_ids: string[];
      assignments?: Array<{ class_name: string; section?: string }>;
    },
  ) {
    return this.schoolPortal.createTest(this.supa.extractToken(auth), body);
  }

  @Get('tests/:id')
  getTestDetail(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
  ) {
    return this.schoolPortal.getTestDetail(this.supa.extractToken(auth), id);
  }

  @Patch('tests/:id')
  updateTest(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
    @Body()
    body: {
      name?: string;
      description?: string;
      duration_minutes?: number;
      is_active?: boolean;
      question_ids?: string[];
      assignments?: Array<{ class_name: string; section?: string }>;
    },
  ) {
    return this.schoolPortal.updateTest(
      this.supa.extractToken(auth),
      id,
      body,
    );
  }

  @Get('reports')
  getReports(@Headers('authorization') auth?: string) {
    return this.schoolPortal.getSchoolReports(this.supa.extractToken(auth));
  }
}
