
import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';

import { CmsService } from './cms.service';

@Controller('cms')
export class CmsController {
  constructor(private readonly cms: CmsService) {}

  private token(header?: string) {
    const match = header?.match(/^Bearer\s+(\S+)$/i);
    return match?.[1] ?? '';
  }

  @Get('grades')
  getGrades(
    @Headers('authorization') auth: string,
    @Query('curriculumId') curriculumId?: string,
  ) {
    return this.cms.getGrades(this.token(auth), curriculumId);
  }

  @Get('subjects')
  getSubjects(
    @Headers('authorization') auth: string,
    @Query('curriculumId') curriculumId?: string,
    @Query('gradeId') gradeId?: string,
  ) {
    return this.cms.getSubjects(this.token(auth), curriculumId, gradeId);
  }

  @Get('chapters')
  getChapters(
    @Headers('authorization') auth: string,
    @Query('subjectId') subjectId?: string,
    @Query('curriculumId') curriculumId?: string,
    @Query('gradeId') gradeId?: string,
    @Query('includeInactive') includeInactive?: string,
  ) {
    return this.cms.getChapters(
      this.token(auth),
      subjectId,
      curriculumId,
      gradeId,
      includeInactive === 'true',
    );
  }

  @Get('exams')
  getExams(@Headers('authorization') auth: string) {
    return this.cms.getExams(this.token(auth));
  }

  @Get('curricula')
  getCurricula(
    @Headers('authorization') auth: string,
    @Query('examId') examId?: string,
  ) {
    return this.cms.getCurricula(this.token(auth), examId);
  }

  @Get('topics')
  getTopics(
    @Headers('authorization') auth: string,
    @Query('chapterId') chapterId?: string,
    @Query('includeInactive') includeInactive?: string,
  ) {
    return this.cms.getTopics(
      this.token(auth),
      chapterId,
      includeInactive === 'true',
    );
  }

  @Get('questions')
  getQuestions(
    @Headers('authorization') auth: string,
    @Query('examId') examId?: string,
    @Query('curriculumId') curriculumId?: string,
    @Query('gradeId') gradeId?: string,
    @Query('subjectId') subjectId?: string,
    @Query('chapterId') chapterId?: string,
    @Query('topicId') topicId?: string,
    @Query('status') status?: string,
    @Query('questionType') questionType?: string,
    @Query('difficulty') difficulty?: string,
    @Query('sourceType') sourceType?: string,
    @Query('ownership') ownership?: string,
    @Query('pyqYear') pyqYear?: string,
    @Query('search') search?: string,
  ) {
    return this.cms.getQuestions(this.token(auth), {
      examId,
      curriculumId,
      gradeId,
      subjectId,
      chapterId,
      topicId,
      status,
      questionType,
      difficulty,
      sourceType,
      ownership,
      pyqYear: pyqYear ? Number(pyqYear) : undefined,
      search,
    });
  }

  @Get('questions/:id')
  getQuestion(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
  ) {
    return this.cms.getQuestion(this.token(auth), id);
  }

  @Post('questions')
  createQuestion(
    @Headers('authorization') auth: string,
    @Body() body: any,
  ) {
    return this.cms.createQuestion(this.token(auth), body);
  }

  @Post('questions/bulk-import')
  bulkImportQuestions(
    @Headers('authorization') auth: string,
    @Body() body: { questions: any[] },
  ) {
    return this.cms.bulkImportQuestions(
      this.token(auth),
      body?.questions,
    );
  }

  @Post('questions/bulk-action')
  bulkQuestionAction(
    @Headers('authorization') auth: string,
    @Body()
    body: {
      ids: string[];
      action:
        | 'SUBMIT_REVIEW'
        | 'APPROVE'
        | 'PUBLISH'
        | 'RETURN_DRAFT'
        | 'REJECT'
        | 'ARCHIVE';
      comments?: string;
    },
  ) {
    return this.cms.bulkQuestionAction(this.token(auth), body);
  }

  @Patch('questions/:id')
  updateQuestion(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.cms.updateQuestion(this.token(auth), id, body);
  }

  @Post('questions/:id/submit-review')
  submitReview(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
  ) {
    return this.cms.submitReview(this.token(auth), id);
  }

  @Post('questions/:id/review')
  reviewQuestion(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
    @Body() body: {
      decision: 'APPROVED' | 'REJECTED' | 'RETURNED';
      comments?: string;
    },
  ) {
    return this.cms.reviewQuestion(this.token(auth), id, body);
  }

  @Post('questions/:id/publish')
  publishQuestion(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
  ) {
    return this.cms.publishQuestion(this.token(auth), id);
  }

  @Post('questions/:id/archive')
  archiveQuestion(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
  ) {
    return this.cms.archiveQuestion(this.token(auth), id);
  }

  @Post('questions/:id/new-version')
  createQuestionVersion(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
  ) {
    return this.cms.createQuestionVersion(this.token(auth), id);
  }

  // Syllabus management

  @Get('syllabus/topic-index')
  getTopicIndex(@Headers('authorization') auth: string) {
    return this.cms.getTopicIndex(this.token(auth));
  }

  @Get('syllabus/overview')
  getSyllabusOverview(@Headers('authorization') auth: string) {
    return this.cms.getSyllabusOverview(this.token(auth));
  }

  @Get('pyqs/summary')
  getPyqSummary(@Headers('authorization') auth: string) {
    return this.cms.getPyqSummary(this.token(auth));
  }

  @Post('pyqs/publish')
  publishPyqPaper(
    @Headers('authorization') auth: string,
    @Body() body: { pyqYear?: number; pyqExam?: string; pyqPaper?: string },
  ) {
    return this.cms.publishPyqPaper(this.token(auth), body);
  }

  @Post('pyqs/extract-media')
  extractPyqMedia(
    @Headers('authorization') auth: string,
    @Body()
    body: {
      examCode?: string;
      defaultYear?: number;
      defaultExamLabel?: string;
      defaultPaperLabel?: string;
      files: Array<{
        fileName: string;
        mimeType: string;
        base64Data: string;
      }>;
    },
  ) {
    return this.cms.extractPyqMedia(this.token(auth), body);
  }

  @Post('syllabus/exams')
  createExam(
    @Headers('authorization') auth: string,
    @Body() body: { name: string; code: string; description?: string },
  ) {
    return this.cms.createExam(this.token(auth), body);
  }

  @Patch('syllabus/exams/:id')
  updateExam(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
    @Body() body: { name?: string; code?: string; description?: string; is_active?: boolean },
  ) {
    return this.cms.updateExam(this.token(auth), id, body);
  }

  @Post('syllabus/curricula')
  createCurriculum(
    @Headers('authorization') auth: string,
    @Body() body: { exam_id: string; name: string; description?: string },
  ) {
    return this.cms.createCurriculum(this.token(auth), body);
  }

  @Patch('syllabus/curricula/:id')
  updateCurriculum(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
    @Body() body: { name?: string; description?: string; is_active?: boolean },
  ) {
    return this.cms.updateCurriculum(this.token(auth), id, body);
  }

  @Post('syllabus/curricula/:id/grades')
  assignCurriculumGrade(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
    @Body() body: { grade_id: string; sequence?: number },
  ) {
    return this.cms.assignCurriculumGrade(this.token(auth), id, body);
  }

  @Delete('syllabus/curricula/:id/grades/:gradeId')
  removeCurriculumGrade(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
    @Param('gradeId') gradeId: string,
  ) {
    return this.cms.removeCurriculumGrade(this.token(auth), id, gradeId);
  }

  @Post('syllabus/subjects')
  createSubjectMapping(
    @Headers('authorization') auth: string,
    @Body() body: {
      exam_id: string;
      curriculum_id: string;
      grade_id: string;
      name: string;
      code: string;
      sequence?: number;
    },
  ) {
    return this.cms.createSubjectMapping(this.token(auth), body);
  }

  @Patch('syllabus/subjects/:mappingId')
  updateSubjectMapping(
    @Headers('authorization') auth: string,
    @Param('mappingId') mappingId: string,
    @Body() body: { name?: string; code?: string; sequence?: number; is_active?: boolean },
  ) {
    return this.cms.updateSubjectMapping(this.token(auth), mappingId, body);
  }

  @Delete('syllabus/subjects/:mappingId')
  deleteSubjectMapping(
    @Headers('authorization') auth: string,
    @Param('mappingId') mappingId: string,
  ) {
    return this.cms.deleteSubjectMapping(this.token(auth), mappingId);
  }

  @Post('syllabus/chapters')
  createChapter(
    @Headers('authorization') auth: string,
    @Body() body: {
      curriculum_subject_id: string;
      name: string;
      description?: string;
      sequence?: number;
    },
  ) {
    return this.cms.createChapter(this.token(auth), body);
  }

  @Patch('syllabus/chapters/:id')
  updateChapter(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
    @Body() body: {
      name?: string;
      description?: string;
      sequence?: number;
      is_active?: boolean;
    },
  ) {
    return this.cms.updateChapter(this.token(auth), id, body);
  }

  @Post('syllabus/topics')
  createTopic(
    @Headers('authorization') auth: string,
    @Body() body: {
      chapter_id: string;
      name: string;
      description?: string;
      sequence?: number;
    },
  ) {
    return this.cms.createTopic(this.token(auth), body);
  }

  @Patch('syllabus/topics/:id')
  updateTopic(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
    @Body() body: {
      name?: string;
      description?: string;
      sequence?: number;
      is_active?: boolean;
    },
  ) {
    return this.cms.updateTopic(this.token(auth), id, body);
  }

  @Post('syllabus/bulk-import')
  bulkImportSyllabus(
    @Headers('authorization') auth: string,
    @Body()
    body: {
      rows: Array<{
        exam_name?: string;
        exam_code?: string;
        curriculum_name?: string;
        grade_name?: string;
        grade_code?: string;
        subject_name: string;
        subject_code?: string;
        chapter_name: string;
        chapter_description?: string;
        topic_name: string;
        topic_description?: string;
        sequence?: number;
      }>;
    },
  ) {
    return this.cms.bulkImportSyllabus(this.token(auth), body?.rows);
  }
}
