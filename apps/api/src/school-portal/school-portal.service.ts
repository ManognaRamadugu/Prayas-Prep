import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { SupabaseAdminService } from '../common/supabase-admin.service';
import { resolveFilteredTopicIds } from '../common/syllabus-filter.helper';
import { NotificationsService } from '../notifications/notifications.service';

export type SchoolQuestionInput = {
  question_text: string;
  question_type: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'NUMERICAL' | 'TRUE_FALSE';
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  source_type?: 'VERIFIED' | 'IMPORTED' | 'PREVIOUS_YEAR' | 'TEACHER_CREATED';
  explanation?: string;
  hint?: string;
  marks?: number;
  negative_marks?: number;
  tags?: string[];
  topic_ids: string[];
  options?: Array<{ option_text: string; is_correct: boolean }>;
  answer_text?: string;
  publish?: boolean;
};

@Injectable()
export class SchoolPortalService {
  constructor(
    private readonly supa: SupabaseAdminService,
    private readonly notifications: NotificationsService,
  ) {}

  private get db() {
    return this.supa.db;
  }

  private async authorizeSchoolAdmin(token: string) {
    const auth = await this.supa.authenticate(token, ['SCHOOL_ADMIN']);
    if (!auth.schoolId) {
      throw new ForbiddenException(
        'Your account must belong to an active school.',
      );
    }
    return { userId: auth.userId, schoolId: auth.schoolId };
  }

  private validateQuestionInput(input: SchoolQuestionInput) {
    if (!input.question_text?.trim()) {
      throw new BadRequestException('Question text is required.');
    }
    if (
      !['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'NUMERICAL', 'TRUE_FALSE'].includes(
        input.question_type,
      )
    ) {
      throw new BadRequestException('Invalid question type.');
    }
    if (!['EASY', 'MEDIUM', 'HARD'].includes(input.difficulty)) {
      throw new BadRequestException('Invalid difficulty.');
    }
    if (!Array.isArray(input.topic_ids) || input.topic_ids.length === 0) {
      throw new BadRequestException('Select at least one topic.');
    }
    if (input.question_type === 'NUMERICAL') {
      if (!input.answer_text?.trim()) {
        throw new BadRequestException('Numerical answer is required.');
      }
    } else {
      const options = input.options ?? [];
      const correct = options.filter((o) => o.is_correct);
      if (options.length < 2 || correct.length === 0) {
        throw new BadRequestException(
          'Provide at least two options and mark the correct answer.',
        );
      }
      if (
        (input.question_type === 'SINGLE_CHOICE' ||
          input.question_type === 'TRUE_FALSE') &&
        correct.length !== 1
      ) {
        throw new BadRequestException(
          'Single-choice and True/False questions require exactly one correct option.',
        );
      }
    }
  }

  async getSyllabusOptions(token: string) {
    await this.authorizeSchoolAdmin(token);

    const [examsRes, curriculaRes, gradesRes, subjectsRes, csRes, chaptersRes, topicsRes] =
      await Promise.all([
        this.db.from('exams').select('id, name, code').eq('is_active', true).order('name'),
        this.db.from('curricula').select('id, exam_id, name').eq('is_active', true).order('name'),
        this.db.from('grades').select('id, name, code, sequence').eq('is_active', true).order('sequence'),
        this.db.from('subjects').select('id, name, code, exam_id').eq('is_active', true).order('name'),
        this.db.from('curriculum_subjects').select('id, curriculum_id, subject_id, grade_id'),
        this.db.from('chapters').select('id, curriculum_subject_id, name, sequence').eq('is_active', true).order('sequence'),
        this.db.from('topics').select('id, chapter_id, name, sequence').eq('is_active', true).order('sequence'),
      ]);

    if (
      examsRes.error ||
      curriculaRes.error ||
      gradesRes.error ||
      subjectsRes.error ||
      csRes.error ||
      chaptersRes.error ||
      topicsRes.error
    ) {
      throw new InternalServerErrorException('Unable to load syllabus.');
    }

    return {
      exams: examsRes.data ?? [],
      curricula: curriculaRes.data ?? [],
      grades: gradesRes.data ?? [],
      subjects: subjectsRes.data ?? [],
      curriculumSubjects: csRes.data ?? [],
      chapters: chaptersRes.data ?? [],
      topics: topicsRes.data ?? [],
    };
  }

  async listQuestions(
    token: string,
    filters: {
      scope?: 'master' | 'school' | 'all';
      examId?: string;
      gradeId?: string;
      subjectId?: string;
      chapterId?: string;
      topicId?: string;
      questionType?: string;
      difficulty?: string;
      sourceType?: string;
      status?: string;
      search?: string;
    },
  ) {
    const { schoolId } = await this.authorizeSchoolAdmin(token);
    const scope = filters.scope ?? 'master';

    const matchingTopicIds = await resolveFilteredTopicIds(this.db, filters);
    if (matchingTopicIds !== null && matchingTopicIds.length === 0) {
      return [];
    }

    let query = this.db
      .from('questions')
      .select(`
        id,
        school_id,
        question_text,
        question_type,
        difficulty,
        marks,
        negative_marks,
        status,
        is_active,
        source_type,
        tags,
        explanation,
        hint,
        created_at,
        question_topics(topic_id),
        question_options(id, option_text, option_order, is_correct),
        question_answers(id, answer_text)
      `)
      .order('created_at', { ascending: false });

    if (scope === 'master') {
      query = query
        .is('school_id', null)
        .eq('status', 'PUBLISHED')
        .eq('is_active', true);
    } else if (scope === 'school') {
      query = query.eq('school_id', schoolId);
      if (filters.status) {
        query = query.eq('status', filters.status.toUpperCase());
      }
    } else {
      query = query.or(
        `and(school_id.is.null,status.eq.PUBLISHED,is_active.eq.true),and(school_id.eq.${schoolId},is_active.eq.true)`,
      );
    }

    if (filters.questionType) {
      query = query.eq('question_type', filters.questionType.toUpperCase());
    }
    if (filters.difficulty) {
      query = query.eq('difficulty', filters.difficulty.toUpperCase());
    }
    if (filters.sourceType) {
      query = query.eq('source_type', filters.sourceType.toUpperCase());
    }

    const { data, error } = await query;
    if (error) {
      console.error('School listQuestions error:', error);
      throw new InternalServerErrorException(
        `Unable to load questions: ${error.message}`,
      );
    }

    const searchTerm = filters.search?.trim().toLowerCase() ?? '';
    const topicSet = matchingTopicIds ? new Set(matchingTopicIds) : null;

    return (data ?? []).filter((q: any) => {
      if (topicSet) {
        const hasTopic = q.question_topics?.some((t: any) =>
          topicSet.has(t.topic_id),
        );
        if (!hasTopic) return false;
      }

      if (searchTerm) {
        const textMatch = String(q.question_text ?? '')
          .toLowerCase()
          .includes(searchTerm);
        const tagMatch = Array.isArray(q.tags)
          ? q.tags.some((t: string) => t.toLowerCase().includes(searchTerm))
          : false;
        if (!textMatch && !tagMatch) return false;
      }

      return true;
    });
  }

  async createSchoolQuestion(token: string, input: SchoolQuestionInput) {
    const { userId, schoolId } = await this.authorizeSchoolAdmin(token);
    this.validateQuestionInput(input);

    const topicIds = [...new Set(input.topic_ids)];
    const { data: topics } = await this.db
      .from('topics')
      .select('id')
      .in('id', topicIds);

    if (!topics || topics.length !== topicIds.length) {
      throw new BadRequestException('One or more selected topics are invalid.');
    }

    const publish = input.publish !== false;

    const { data: created, error } = await this.db
      .from('questions')
      .insert({
        school_id: schoolId,
        question_text: input.question_text.trim(),
        question_type: input.question_type,
        difficulty: input.difficulty,
        source_type: input.source_type ?? 'TEACHER_CREATED',
        explanation: input.explanation?.trim() || null,
        hint: input.hint?.trim() || null,
        marks: input.marks ?? 4,
        negative_marks: input.negative_marks ?? 1,
        tags: input.tags ?? [],
        is_group_question: false,
        status: publish ? 'PUBLISHED' : 'DRAFT',
        is_active: publish,
        created_by: userId,
        published_at: publish ? new Date().toISOString() : null,
      })
      .select('id')
      .single();

    if (error || !created) {
      throw new InternalServerErrorException('Unable to create school question.');
    }

    try {
      if (input.question_type === 'NUMERICAL' && input.answer_text?.trim()) {
        const { error: ansErr } = await this.db.from('question_answers').insert({
          question_id: created.id,
          answer_text: input.answer_text.trim(),
        });
        if (ansErr) throw ansErr;
      } else if (input.options?.length) {
        const { error: optErr } = await this.db.from('question_options').insert(
          input.options.map((o, idx) => ({
            question_id: created.id,
            option_text: o.option_text.trim(),
            option_order: idx + 1,
            is_correct: o.is_correct,
          })),
        );
        if (optErr) throw optErr;
      }

      const { error: topErr } = await this.db.from('question_topics').insert(
        topicIds.map((topicId) => ({
          question_id: created.id,
          topic_id: topicId,
        })),
      );
      if (topErr) throw topErr;

      return { id: created.id, school_id: schoolId };
    } catch {
      await this.db.from('questions').delete().eq('id', created.id);
      throw new InternalServerErrorException(
        'Question could not be saved. Changes rolled back.',
      );
    }
  }

  async bulkImportSchoolQuestions(
    token: string,
    questions: SchoolQuestionInput[],
  ) {
    const { userId, schoolId } = await this.authorizeSchoolAdmin(token);

    if (!Array.isArray(questions) || questions.length === 0) {
      throw new BadRequestException('No questions provided for import.');
    }
    if (questions.length > 500) {
      throw new BadRequestException(
        'Maximum 500 questions can be imported per batch.',
      );
    }

    const allTopicIds = new Set<string>();
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      try {
        this.validateQuestionInput(q);
      } catch (err) {
        if (err instanceof BadRequestException) {
          throw new BadRequestException(`Row ${i + 2}: ${err.message}`);
        }
        throw err;
      }
      q.topic_ids.forEach((id) => allTopicIds.add(id));
    }

    const topicList = [...allTopicIds];
    const { data: validTopics, error: topicErr } = await this.db
      .from('topics')
      .select('id')
      .in('id', topicList);

    if (topicErr || !validTopics || validTopics.length !== topicList.length) {
      throw new BadRequestException(
        'One or more selected syllabus topics are invalid.',
      );
    }

    const createdIds: string[] = [];
    try {
      for (const q of questions) {
        const publish = q.publish !== false;
        const { data: created, error } = await this.db
          .from('questions')
          .insert({
            school_id: schoolId,
            question_text: q.question_text.trim(),
            question_type: q.question_type,
            difficulty: q.difficulty,
            source_type: q.source_type ?? 'IMPORTED',
            explanation: q.explanation?.trim() || null,
            hint: q.hint?.trim() || null,
            marks: q.marks ?? 4,
            negative_marks: q.negative_marks ?? 1,
            tags: q.tags ?? [],
            is_group_question: false,
            status: publish ? 'PUBLISHED' : 'DRAFT',
            is_active: publish,
            created_by: userId,
            published_at: publish ? new Date().toISOString() : null,
          })
          .select('id')
          .single();

        if (error || !created) {
          throw new InternalServerErrorException('Unable to insert question.');
        }
        createdIds.push(created.id);

        if (q.question_type === 'NUMERICAL' && q.answer_text?.trim()) {
          const { error: ansErr } = await this.db
            .from('question_answers')
            .insert({
              question_id: created.id,
              answer_text: q.answer_text.trim(),
            });
          if (ansErr) throw ansErr;
        } else if (q.options?.length) {
          const { error: optErr } = await this.db
            .from('question_options')
            .insert(
              q.options.map((o, idx) => ({
                question_id: created.id,
                option_text: o.option_text.trim(),
                option_order: idx + 1,
                is_correct: o.is_correct,
              })),
            );
          if (optErr) throw optErr;
        }

        const uniqueTopics = [...new Set(q.topic_ids)];
        const { error: topErr } = await this.db.from('question_topics').insert(
          uniqueTopics.map((topicId) => ({
            question_id: created.id,
            topic_id: topicId,
          })),
        );
        if (topErr) throw topErr;
      }

      return { imported_count: createdIds.length, school_id: schoolId };
    } catch {
      if (createdIds.length > 0) {
        await this.db.from('questions').delete().in('id', createdIds);
      }
      throw new InternalServerErrorException(
        'Bulk import failed. Changes rolled back.',
      );
    }
  }

  async updateSchoolQuestion(
    token: string,
    questionId: string,
    input: SchoolQuestionInput,
  ) {
    const { schoolId } = await this.authorizeSchoolAdmin(token);
    this.validateQuestionInput(input);

    const { data: existing, error: findErr } = await this.db
      .from('questions')
      .select('id, school_id')
      .eq('id', questionId)
      .maybeSingle();

    if (findErr) {
      throw new InternalServerErrorException('Unable to find question.');
    }
    if (!existing) throw new NotFoundException('Question not found.');
    if (existing.school_id !== schoolId) {
      throw new ForbiddenException(
        'You can only edit questions created by your own school.',
      );
    }

    const { error: updateErr } = await this.db
      .from('questions')
      .update({
        question_text: input.question_text.trim(),
        question_type: input.question_type,
        difficulty: input.difficulty,
        explanation: input.explanation?.trim() || null,
        hint: input.hint?.trim() || null,
        marks: input.marks ?? 4,
        negative_marks: input.negative_marks ?? 1,
        tags: input.tags ?? [],
      })
      .eq('id', questionId)
      .eq('school_id', schoolId);

    if (updateErr) {
      throw new InternalServerErrorException('Unable to update question.');
    }

    const topicIds = [...new Set(input.topic_ids)];
    await this.db.from('question_topics').delete().eq('question_id', questionId);
    await this.db.from('question_topics').insert(
      topicIds.map((topicId) => ({ question_id: questionId, topic_id: topicId })),
    );

    await this.db.from('question_options').delete().eq('question_id', questionId);
    await this.db.from('question_answers').delete().eq('question_id', questionId);

    if (input.question_type === 'NUMERICAL' && input.answer_text?.trim()) {
      await this.db.from('question_answers').insert({
        question_id: questionId,
        answer_text: input.answer_text.trim(),
      });
    } else if (input.options?.length) {
      await this.db.from('question_options').insert(
        input.options.map((o, idx) => ({
          question_id: questionId,
          option_text: o.option_text.trim(),
          option_order: idx + 1,
          is_correct: o.is_correct,
        })),
      );
    }

    return { id: questionId, updated: true };
  }

  async toggleSchoolQuestionStatus(
    token: string,
    questionId: string,
    isActive: boolean,
  ) {
    const { schoolId } = await this.authorizeSchoolAdmin(token);

    const { data: existing } = await this.db
      .from('questions')
      .select('id, school_id')
      .eq('id', questionId)
      .maybeSingle();

    if (!existing) throw new NotFoundException('Question not found.');
    if (existing.school_id !== schoolId) {
      throw new ForbiddenException(
        'You can only change status of your own school questions.',
      );
    }

    const { data, error } = await this.db
      .from('questions')
      .update({
        is_active: isActive,
        status: isActive ? 'PUBLISHED' : 'ARCHIVED',
      })
      .eq('id', questionId)
      .eq('school_id', schoolId)
      .select('id, status, is_active')
      .single();

    if (error) {
      throw new InternalServerErrorException('Unable to update question status.');
    }
    return data;
  }

  // ------------------------------------------------------------------
  // TEST MANAGEMENT
  // ------------------------------------------------------------------

  async listTests(token: string) {
    const { schoolId } = await this.authorizeSchoolAdmin(token);

    const { data: tests, error } = await this.db
      .from('tests')
      .select(`
        id,
        school_id,
        curriculum_id,
        name,
        description,
        test_type,
        duration_minutes,
        total_questions,
        total_marks,
        is_active,
        created_at,
        curricula(id, name, exams(id, name, code)),
        test_assignments(id, class_name, section)
      `)
      .eq('school_id', schoolId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('School listTests error:', error);
      throw new InternalServerErrorException(
        `Unable to load school tests: ${error.message}`,
      );
    }

    const testIds = (tests ?? []).map((t: any) => t.id);
    if (!testIds.length) return [];

    const { data: attempts } = await this.db
      .from('attempts')
      .select('id, test_id, status')
      .in('test_id', testIds);

    const attemptMap = new Map<string, { total: number; submitted: number }>();
    for (const a of attempts ?? []) {
      const curr = attemptMap.get(a.test_id) ?? { total: 0, submitted: 0 };
      curr.total += 1;
      if (a.status === 'SUBMITTED') curr.submitted += 1;
      attemptMap.set(a.test_id, curr);
    }

    return (tests ?? []).map((t: any) => ({
      ...t,
      attempt_count: attemptMap.get(t.id)?.total ?? 0,
      submitted_count: attemptMap.get(t.id)?.submitted ?? 0,
    }));
  }

  private async validateTestQuestions(schoolId: string, questionIds: string[]) {
    const uniqueIds = [...new Set(questionIds)].filter(Boolean);
    if (!uniqueIds.length) {
      throw new BadRequestException('Select at least one question for the test.');
    }

    const { data: questions, error } = await this.db
      .from('questions')
      .select('id, school_id, marks, status, is_active')
      .in('id', uniqueIds);

    if (error) {
      throw new InternalServerErrorException('Unable to verify test questions.');
    }

    if (!questions || questions.length !== uniqueIds.length) {
      throw new BadRequestException('One or more selected questions do not exist.');
    }

    for (const q of questions) {
      const allowedMaster =
        q.school_id === null && q.status === 'PUBLISHED' && q.is_active;
      const allowedSchool = q.school_id === schoolId && q.is_active;
      if (!allowedMaster && !allowedSchool) {
        throw new ForbiddenException(
          'Tests can only include published Master Bank questions or active questions from your school.',
        );
      }
    }

    const totalMarks = questions.reduce(
      (sum: number, q: any) => sum + Number(q.marks ?? 1),
      0,
    );

    return { uniqueIds, totalMarks };
  }

  async createTest(
    token: string,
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
    const { userId, schoolId } = await this.authorizeSchoolAdmin(token);

    if (!body.name?.trim() || !body.curriculum_id) {
      throw new BadRequestException('Test name and curriculum are required.');
    }
    const duration = Number(body.duration_minutes ?? 60);
    if (!Number.isFinite(duration) || duration < 1 || duration > 600) {
      throw new BadRequestException('Duration must be between 1 and 600 minutes.');
    }

    const { uniqueIds, totalMarks } = await this.validateTestQuestions(
      schoolId,
      body.question_ids ?? [],
    );

    const { data: test, error } = await this.db
      .from('tests')
      .insert({
        school_id: schoolId,
        curriculum_id: body.curriculum_id,
        name: body.name.trim(),
        description: body.description?.trim() || null,
        test_type: body.test_type || 'WEEKLY',
        duration_minutes: Math.round(duration),
        total_questions: uniqueIds.length,
        total_marks: totalMarks,
        is_active: body.is_active !== false,
        created_by: userId,
      })
      .select('*')
      .single();

    if (error || !test) {
      throw new InternalServerErrorException('Unable to create test.');
    }

    try {
      const { error: tqError } = await this.db.from('test_questions').insert(
        uniqueIds.map((qId, idx) => ({
          test_id: test.id,
          question_id: qId,
          question_order: idx + 1,
        })),
      );
      if (tqError) throw tqError;

      const assignments = (body.assignments ?? []).filter((a) =>
        a.class_name?.trim(),
      );
      if (assignments.length > 0) {
        const { error: assignErr } = await this.db
          .from('test_assignments')
          .insert(
            assignments.map((a) => ({
              test_id: test.id,
              school_id: schoolId,
              class_name: a.class_name.trim(),
              section: (a.section?.trim() || 'ALL').toUpperCase(),
            })),
          );
        if (assignErr) throw assignErr;

        if (test.is_active) {
          this.notifications
            .notifySchoolTestPublished({
              testId: test.id,
              testName: test.name,
              testType: test.test_type,
              schoolId,
              assignments,
            })
            .catch(() => {});
        }
      }

      return test;
    } catch {
      await this.db.from('tests').delete().eq('id', test.id);
      throw new InternalServerErrorException(
        'Test questions or assignments could not be saved.',
      );
    }
  }

  async getTestDetail(token: string, testId: string) {
    const { schoolId } = await this.authorizeSchoolAdmin(token);

    const { data: test, error } = await this.db
      .from('tests')
      .select(`
        *,
        curricula(id, name, exams(id, name, code)),
        test_assignments(id, class_name, section)
      `)
      .eq('id', testId)
      .eq('school_id', schoolId)
      .maybeSingle();

    if (error) throw new InternalServerErrorException('Unable to load test.');
    if (!test) throw new NotFoundException('Test not found.');

    const [tqRes, attemptsRes, studentsRes] = await Promise.all([
      this.db
        .from('test_questions')
        .select(
          'id, question_order, questions(id, question_text, question_type, difficulty, marks, school_id)',
        )
        .eq('test_id', testId)
        .order('question_order'),
      this.db
        .from('attempts')
        .select(`
          id,
          student_id,
          status,
          started_at,
          submitted_at,
          score,
          results(total_questions, attempted_questions, correct_answers, incorrect_answers, skipped_questions, total_score, percentage)
        `)
        .eq('test_id', testId)
        .order('created_at', { ascending: false }),
      this.db
        .from('school_students')
        .select('id, linked_user_id, full_name, roll_number, class_name, section')
        .eq('school_id', schoolId),
    ]);

    const studentByUserId = new Map(
      (studentsRes.data ?? [])
        .filter((s: any) => s.linked_user_id)
        .map((s: any) => [s.linked_user_id, s]),
    );

    const attempts = (attemptsRes.data ?? [])
      .filter((a: any) => studentByUserId.has(a.student_id))
      .map((a: any) => {
        const student = studentByUserId.get(a.student_id);
        const result = Array.isArray(a.results) ? a.results[0] : a.results;
        return {
          ...a,
          student_name: student?.full_name ?? 'Student',
          roll_number: student?.roll_number ?? '',
          class_name: student?.class_name ?? '',
          section: student?.section ?? '',
          result: result ?? null,
        };
      });

    return {
      test,
      questions: tqRes.data ?? [],
      attempts,
    };
  }

  async updateTest(
    token: string,
    testId: string,
    body: {
      name?: string;
      description?: string;
      duration_minutes?: number;
      is_active?: boolean;
      question_ids?: string[];
      assignments?: Array<{ class_name: string; section?: string }>;
    },
  ) {
    const { schoolId } = await this.authorizeSchoolAdmin(token);

    const { data: existing } = await this.db
      .from('tests')
      .select('id, school_id')
      .eq('id', testId)
      .maybeSingle();

    if (!existing) throw new NotFoundException('Test not found.');
    if (existing.school_id !== schoolId) {
      throw new ForbiddenException('You can only update your own school tests.');
    }

    const update: Record<string, any> = {};
    if (body.name !== undefined) update.name = body.name.trim();
    if (body.description !== undefined)
      update.description = body.description.trim() || null;
    if (body.duration_minutes !== undefined)
      update.duration_minutes = Math.round(Number(body.duration_minutes));
    if (body.is_active !== undefined) update.is_active = body.is_active;

    if (body.question_ids) {
      const { uniqueIds, totalMarks } = await this.validateTestQuestions(
        schoolId,
        body.question_ids,
      );
      update.total_questions = uniqueIds.length;
      update.total_marks = totalMarks;

      await this.db.from('test_questions').delete().eq('test_id', testId);
      await this.db.from('test_questions').insert(
        uniqueIds.map((qId, idx) => ({
          test_id: testId,
          question_id: qId,
          question_order: idx + 1,
        })),
      );
    }

    if (body.assignments) {
      await this.db
        .from('test_assignments')
        .delete()
        .eq('test_id', testId)
        .eq('school_id', schoolId);

      const cleanAssignments = body.assignments.filter((a) =>
        a.class_name?.trim(),
      );
      if (cleanAssignments.length > 0) {
        await this.db.from('test_assignments').insert(
          cleanAssignments.map((a) => ({
            test_id: testId,
            school_id: schoolId,
            class_name: a.class_name.trim(),
            section: (a.section?.trim() || 'ALL').toUpperCase(),
          })),
        );
      }
    }

    if (Object.keys(update).length > 0) {
      const { error } = await this.db
        .from('tests')
        .update(update)
        .eq('id', testId)
        .eq('school_id', schoolId);
      if (error) {
        throw new InternalServerErrorException('Unable to update test.');
      }
    }

    const [{ data: updatedTest }, { data: currentAssignments }] = await Promise.all([
      this.db
        .from('tests')
        .select('id, name, test_type, is_active')
        .eq('id', testId)
        .eq('school_id', schoolId)
        .maybeSingle(),
      this.db
        .from('test_assignments')
        .select('class_name, section')
        .eq('test_id', testId)
        .eq('school_id', schoolId),
    ]);

    if (updatedTest?.is_active && currentAssignments && currentAssignments.length > 0) {
      this.notifications
        .notifySchoolTestPublished({
          testId: updatedTest.id,
          testName: updatedTest.name,
          testType: updatedTest.test_type,
          schoolId,
          assignments: currentAssignments,
        })
        .catch(() => {});
    }

    return { id: testId, updated: true };
  }

  // ------------------------------------------------------------------
  // SCHOOL REPORTS & ANALYTICS
  // ------------------------------------------------------------------

  async getSchoolReports(token: string) {
    const { schoolId } = await this.authorizeSchoolAdmin(token);

    const [studentsRes, testsRes] = await Promise.all([
      this.db
        .from('school_students')
        .select('id, linked_user_id, full_name, roll_number, class_name, section, status')
        .eq('school_id', schoolId),
      this.db
        .from('tests')
        .select('id, name, test_type, total_marks, is_active')
        .eq('school_id', schoolId),
    ]);

    if (studentsRes.error || testsRes.error) {
      const msg = studentsRes.error?.message || testsRes.error?.message || '';
      console.error('School reports error:', {
        students: studentsRes.error?.message,
        tests: testsRes.error?.message,
      });
      throw new InternalServerErrorException(
        `Unable to load school report data: ${msg}`,
      );
    }

    const students = studentsRes.data ?? [];
    const tests = testsRes.data ?? [];
    const linkedUsers = students
      .map((s: any) => s.linked_user_id)
      .filter(Boolean);

    let attempts: any[] = [];
    if (linkedUsers.length > 0) {
      const { data: attemptRows } = await this.db
        .from('attempts')
        .select(`
          id,
          student_id,
          test_id,
          topic_id,
          status,
          submitted_at,
          score,
          tests(name, test_type),
          results(total_questions, correct_answers, incorrect_answers, percentage)
        `)
        .in('student_id', linkedUsers)
        .eq('status', 'SUBMITTED')
        .order('submitted_at', { ascending: false });

      attempts = attemptRows ?? [];
    }

    const studentMap = new Map(
      students
        .filter((s: any) => s.linked_user_id)
        .map((s: any) => [s.linked_user_id, s]),
    );

    const percentages = attempts
      .map((a) => {
        const res = Array.isArray(a.results) ? a.results[0] : a.results;
        return Number(res?.percentage ?? NaN);
      })
      .filter((n) => Number.isFinite(n));

    const averagePercentage = percentages.length
      ? Number(
          (
            percentages.reduce((sum, n) => sum + n, 0) / percentages.length
          ).toFixed(1),
        )
      : 0;

    // Class-wise breakdown
    const classStats = new Map<
      string,
      {
        className: string;
        students: number;
        activatedStudents: number;
        attempts: number;
        sumPct: number;
        highestPct: number;
      }
    >();
    for (const s of students) {
      const entry = classStats.get(s.class_name) ?? {
        className: s.class_name,
        students: 0,
        activatedStudents: 0,
        attempts: 0,
        sumPct: 0,
        highestPct: 0,
      };
      entry.students += 1;
      if (s.linked_user_id) entry.activatedStudents += 1;
      classStats.set(s.class_name, entry);
    }

    // Group all submitted attempts by student_id
    const attemptsByUserId = new Map<string, any[]>();
    for (const a of attempts) {
      const st = studentMap.get(a.student_id);
      const res = Array.isArray(a.results) ? a.results[0] : a.results;
      const test = Array.isArray(a.tests) ? a.tests[0] : a.tests;
      const pct = Number(res?.percentage ?? 0);

      if (st && classStats.has(st.class_name)) {
        const cls = classStats.get(st.class_name)!;
        cls.attempts += 1;
        cls.sumPct += pct;
        if (pct > cls.highestPct) cls.highestPct = pct;
      }

      const list = attemptsByUserId.get(a.student_id) ?? [];
      list.push({
        attemptId: a.id,
        testName: test?.name ?? 'Topic Practice',
        testType: test?.test_type ?? 'PRACTICE',
        totalQuestions: Number(res?.total_questions ?? 0),
        correctAnswers: Number(res?.correct_answers ?? 0),
        incorrectAnswers: Number(res?.incorrect_answers ?? 0),
        score: Number(a.score ?? 0),
        percentage: pct,
        submittedAt: a.submitted_at,
      });
      attemptsByUserId.set(a.student_id, list);
    }

    const recentAttempts = attempts.slice(0, 25).map((a) => {
      const st = studentMap.get(a.student_id);
      const res = Array.isArray(a.results) ? a.results[0] : a.results;
      const test = Array.isArray(a.tests) ? a.tests[0] : a.tests;
      return {
        attemptId: a.id,
        studentName: st?.full_name ?? 'Student',
        rollNumber: st?.roll_number ?? '',
        className: st?.class_name ?? '',
        section: st?.section ?? '',
        testName: test?.name ?? 'Topic Practice',
        score: Number(a.score ?? 0),
        percentage: Number(res?.percentage ?? 0),
        submittedAt: a.submitted_at,
      };
    });

    const classBreakdown = Array.from(classStats.values())
      .map((c) => ({
        className: c.className,
        students: c.students,
        activatedStudents: c.activatedStudents,
        attempts: c.attempts,
        averagePercentage: c.attempts
          ? Number((c.sumPct / c.attempts).toFixed(1))
          : 0,
        highestPercentage: Number(c.highestPct.toFixed(1)),
      }))
      .sort((a, b) => a.className.localeCompare(b.className));

    const studentReports = students
      .map((s: any) => {
        const stAttempts = s.linked_user_id
          ? attemptsByUserId.get(s.linked_user_id) ?? []
          : [];
        const avgPct = stAttempts.length
          ? Number(
              (
                stAttempts.reduce((sum, a) => sum + a.percentage, 0) /
                stAttempts.length
              ).toFixed(1),
            )
          : 0;
        const avgScore = stAttempts.length
          ? Number(
              (
                stAttempts.reduce((sum, a) => sum + a.score, 0) /
                stAttempts.length
              ).toFixed(1),
            )
          : 0;
        const bestPct = stAttempts.length
          ? Math.max(...stAttempts.map((a) => a.percentage))
          : 0;

        return {
          studentId: s.id,
          fullName: s.full_name,
          rollNumber: s.roll_number,
          className: s.class_name,
          section: s.section,
          status: s.status,
          isActivated: Boolean(s.linked_user_id),
          attemptsCount: stAttempts.length,
          averageScore: avgScore,
          averagePercentage: avgPct,
          bestPercentage: bestPct,
          lastSubmittedAt: stAttempts[0]?.submittedAt ?? null,
          attempts: stAttempts,
        };
      })
      .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber));

    return {
      summary: {
        totalStudents: students.length,
        activeStudents: students.filter((s: any) => s.status === 'ACTIVE').length,
        activatedStudents: linkedUsers.length,
        totalTests: tests.length,
        publishedTests: tests.filter((t: any) => t.is_active).length,
        submittedAttempts: attempts.length,
        averagePercentage,
      },
      classBreakdown,
      recentAttempts,
      studentReports,
    };
  }
}
