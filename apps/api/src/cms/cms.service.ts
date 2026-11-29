
import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
  NotFoundException,
  ConflictException,
  InternalServerErrorException,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { resolveFilteredTopicIds } from '../common/syllabus-filter.helper';

type QuestionInput = {
  question_text: string;
  question_type: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'NUMERICAL' | 'TRUE_FALSE';
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  source_type?: 'VERIFIED' | 'IMPORTED' | 'PREVIOUS_YEAR' | 'TEACHER_CREATED';
  explanation?: string;
  hint?: string;
  marks?: number;
  negative_marks?: number;
  tags?: string[];
  is_group_question?: boolean;
  topic_ids?: string[];
  options?: Array<{ option_text: string; is_correct: boolean }>;
  answer_text?: string;
};

@Injectable()
export class CmsService {
  private readonly db: SupabaseClient;

  constructor(config: ConfigService) {
    const url = config.get<string>('SUPABASE_URL');
    const key = config.get<string>('SUPABASE_SECRET_KEY');

    if (!url || !key) {
      throw new Error('Missing backend Supabase configuration.');
    }

    this.db = createClient(url, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  private async authorize(token: string): Promise<string> {
    if (!token) {
      throw new UnauthorizedException('Login session required.');
    }

    let authData;

    try {
      const result = await this.db.auth.getUser(token);
      if (result.error || !result.data.user) {
        throw new UnauthorizedException('Invalid or expired login session.');
      }
      authData = result.data;
    } catch {
      throw new UnauthorizedException('Invalid or expired login session.');
    }

    const userId = authData.user.id;

    const { data: roles, error } = await this.db
      .from('user_roles')
      .select('roles!inner(name)')
      .eq('user_id', userId);

    if (error) {
  console.error('Platform role lookup failed:', error);

  throw new InternalServerErrorException({
    message: error.message,
    code: error.code,
    details: error.details,
    hint: error.hint,
  });
}

    const isSuperAdmin = (roles ?? []).some(
      (row: any) => row.roles?.name === 'SUPER_ADMIN',
    );

    if (!isSuperAdmin) {
      throw new ForbiddenException('SUPER_ADMIN access is required.');
    }

    return userId;
  }

  private async failOnError(error: any, message: string): Promise<never> {
    if (error) {
      console.error(message, error);
      throw new InternalServerErrorException(message);
    }
    throw new InternalServerErrorException(message);
  }

  async getExams(token: string) {
    await this.authorize(token);

    const { data, error } = await this.db
      .from('exams')
      .select('id,name,code,description,is_active')
      .order('name');

    if (error) await this.failOnError(error, 'Unable to load exams.');
    return data;
  }

  async getCurricula(token: string, examId?: string) {
    await this.authorize(token);

    let query = this.db
      .from('curricula')
      .select('id,exam_id,academic_level_id,name,description,is_active')
      .order('name');

    if (examId) query = query.eq('exam_id', examId);

    const { data, error } = await query;
    if (error) await this.failOnError(error, 'Unable to load curricula.');
    return data;
  }
async getGrades(token: string, curriculumId?: string) {
    await this.authorize(token);

    if (!curriculumId) {
      const { data, error } = await this.db
        .from('grades')
        .select('id,name,code,sequence,is_active')
        .eq('is_active', true)
        .order('sequence');

      if (error) {
  console.error("GET GRADES SUPABASE ERROR:", error);
  await this.failOnError(error, 'Unable to load grades.');
}
      return data ?? [];
    }

    const { data, error } = await this.db
      .from('curriculum_grades')
      .select(`
        sequence,
        grade:grades!inner(
          id,
          name,
          code,
          is_active
        )
      `)
      .eq('curriculum_id', curriculumId)
      .eq('grade.is_active', true)
      .order('sequence');

    if (error) {
      await this.failOnError(error, 'Unable to load curriculum grades.');
    }

    return (data ?? []).map((row: any) => ({
      ...row.grade,
      sequence: row.sequence,
    }));
  }


  async getSubjects(
    token: string,
    curriculumId?: string,
    gradeId?: string,
  ) {
    await this.authorize(token);

    if (gradeId && !curriculumId) {
      throw new BadRequestException(
        'Curriculum ID is required when selecting a grade.',
      );
    }

    if (curriculumId) {
      let query = this.db
        .from('curriculum_subjects')
        .select(`
          id,
          sequence,
          grade_id,
          subject:subjects(
            id,
            name,
            code,
            exam_id,
            is_active
          )
        `)
        .eq('curriculum_id', curriculumId)
        .order('sequence');

      if (gradeId) {
  query = query.or(`grade_id.eq.${gradeId},grade_id.is.null`);
}
      const { data, error } = await query;

      if (error) {
        await this.failOnError(error, 'Unable to load subjects.');
      }

      return (data ?? [])
  .filter((row: any) => row.subject?.is_active)
  .map((row: any) => ({
    ...row.subject,
    mapping_id: row.id,
    grade_id: row.grade_id,
    is_legacy_mapping: row.grade_id === null,
    sequence: row.sequence,
  }));
    }

    const { data, error } = await this.db
      .from('subjects')
      .select('id,name,code,exam_id,is_active')
      .eq('is_active', true)
      .order('name');

    if (error) {
      await this.failOnError(error, 'Unable to load subjects.');
    }

    return data ?? [];
  }

  async getChapters(
    token: string,
    subjectId?: string,
    curriculumId?: string,
    gradeId?: string,
    includeInactive = false,
  ) {
    await this.authorize(token);

    if (gradeId && !curriculumId) {
      throw new BadRequestException(
        'Curriculum ID is required when selecting a grade.',
      );
    }

    let query = this.db
      .from('chapters')
      .select(`
        id,
        curriculum_subject_id,
        name,
        description,
        sequence,
        is_active,
        curriculum_subject:curriculum_subjects!inner(
          curriculum_id,
          subject_id,
          grade_id
        )
      `)
      .order('sequence');

    if (!includeInactive) {
      query = query.eq('is_active', true);
    }

    if (subjectId) {
      query = query.eq(
        'curriculum_subject.subject_id',
        subjectId,
      );
    }

    if (curriculumId) {
      query = query.eq(
        'curriculum_subject.curriculum_id',
        curriculumId,
      );
    }


    const { data, error } = await query;

    if (error) {
      await this.failOnError(error, 'Unable to load chapters.');
    }
    const filteredData = (data ?? []).filter((chapter: any) => {
  const mapping = Array.isArray(chapter.curriculum_subject)
    ? chapter.curriculum_subject[0]
    : chapter.curriculum_subject;

  return !gradeId || !mapping?.grade_id || mapping.grade_id === gradeId;
});

return filteredData;
  }

  async getTopics(
    token: string,
    chapterId?: string,
    includeInactive = false,
  ) {
    await this.authorize(token);

    let query = this.db
      .from('topics')
      .select('id,chapter_id,name,description,sequence,is_active')
      .order('sequence');

    if (!includeInactive) {
      query = query.eq('is_active', true);
    }

    if (chapterId) query = query.eq('chapter_id', chapterId);

    const { data, error } = await query;
    if (error) await this.failOnError(error, 'Unable to load topics.');
    return data;
  }

  async createSubjectMapping(
    token: string,
    body: {
      exam_id: string;
      curriculum_id: string;
      grade_id: string;
      name: string;
      code: string;
      sequence?: number;
    },
  ) {
    await this.authorize(token);

    const name = body.name?.trim();
    const code = body.code?.trim().toUpperCase();

    if (!body.exam_id || !body.curriculum_id || !body.grade_id || !name || !code) {
      throw new BadRequestException(
        'Exam, curriculum, grade, subject name and code are required.',
      );
    }

    const sequence = body.sequence ?? 1;
    if (!Number.isInteger(sequence) || sequence < 1) {
      throw new BadRequestException('Sequence must be a positive integer.');
    }

    // Verify that the curriculum belongs to the selected exam.
    const { data: curriculum, error: curriculumError } = await this.db
      .from('curricula')
      .select('id, exam_id')
      .eq('id', body.curriculum_id)
      .maybeSingle();

    if (curriculumError) {
      await this.failOnError(curriculumError, 'Unable to verify curriculum.');
    }
    if (!curriculum || curriculum.exam_id !== body.exam_id) {
      throw new BadRequestException(
        'The selected curriculum does not belong to this exam.',
      );
    }

    // Verify that this grade is assigned to the curriculum.
    const { data: gradeMapping, error: gradeError } = await this.db
      .from('curriculum_grades')
      .select('id')
      .eq('curriculum_id', body.curriculum_id)
      .eq('grade_id', body.grade_id)
      .maybeSingle();

    if (gradeError) {
      await this.failOnError(gradeError, 'Unable to verify curriculum grade.');
    }
    if (!gradeMapping) {
      throw new BadRequestException(
        'The selected grade is not assigned to this curriculum.',
      );
    }

    // Reuse the subject if its exam-specific code already exists.
    let { data: subject, error: subjectError } = await this.db
      .from('subjects')
      .select('id')
      .eq('exam_id', body.exam_id)
      .eq('code', code)
      .maybeSingle();

    if (subjectError) {
      await this.failOnError(subjectError, 'Unable to find subject.');
    }

    if (!subject) {
      const { data: createdSubject, error: createError } = await this.db
        .from('subjects')
        .insert({
          exam_id: body.exam_id,
          name,
          code,
          display_order: sequence,
          is_active: true,
        })
        .select('id')
        .single();

      if (createError) {
        if (createError.code === '23505') {
          throw new ConflictException(
            'A subject with this code already exists for this exam. Refresh and try again.',
          );
        }
        await this.failOnError(createError, 'Unable to create subject.');
      }

      subject = createdSubject;
      if (!subject) {
  throw new NotFoundException('Unable to find or create subject.');
}
    }

    // Do not duplicate an existing grade-specific mapping.
    const { data: existingMapping, error: mappingFindError } = await this.db
      .from('curriculum_subjects')
      .select('id')
      .eq('curriculum_id', body.curriculum_id)
      .eq('grade_id', body.grade_id)
      .eq('subject_id', subject.id)
      .maybeSingle();

    if (mappingFindError) {
      await this.failOnError(mappingFindError, 'Unable to check subject mapping.');
    }

    if (existingMapping) {
      throw new ConflictException(
        'This subject is already mapped to the selected grade.',
      );
    }

    const { data: mapping, error: mappingError } = await this.db
      .from('curriculum_subjects')
      .insert({
        curriculum_id: body.curriculum_id,
        subject_id: subject.id,
        grade_id: body.grade_id,
        sequence,
      })
      .select('id,curriculum_id,subject_id,grade_id,sequence')
      .single();

    if (mappingError) {
      if (mappingError.code === '23505') {
        throw new ConflictException('This subject mapping already exists.');
      }
      await this.failOnError(mappingError, 'Unable to map subject to grade.');
    }

    return { subject_id: subject.id, mapping };
  }

  async createChapter(
    token: string,
    body: {
      curriculum_subject_id: string;
      name: string;
      description?: string;
      sequence?: number;
    },
  ) {
    await this.authorize(token);

    const name = body.name?.trim();
    if (!body.curriculum_subject_id || !name) {
      throw new BadRequestException('Subject mapping and chapter name are required.');
    }

    const { data: mapping, error: mappingError } = await this.db
      .from('curriculum_subjects')
      .select('id')
      .eq('id', body.curriculum_subject_id)
      .maybeSingle();

    if (mappingError) {
      await this.failOnError(mappingError, 'Unable to verify subject mapping.');
    }
    if (!mapping) throw new NotFoundException('Subject mapping not found.');

    const sequence = body.sequence ?? 1;
    if (!Number.isInteger(sequence) || sequence < 1) {
      throw new BadRequestException('Sequence must be a positive integer.');
    }

    const { data, error } = await this.db
      .from('chapters')
      .insert({
        curriculum_subject_id: body.curriculum_subject_id,
        name,
        description: body.description?.trim() || null,
        sequence,
        is_active: true,
      })
      .select('id,curriculum_subject_id,name,description,sequence,is_active')
      .single();

    if (error?.code === '23505') {
      throw new ConflictException('This chapter already exists for the subject.');
    }
    if (error) await this.failOnError(error, 'Unable to create chapter.');

    return data;
  }

  async updateChapter(
    token: string,
    id: string,
    body: {
      name?: string;
      description?: string;
      sequence?: number;
      is_active?: boolean;
    },
  ) {
    await this.authorize(token);

    const update: Record<string, any> = {};

    if (body.name !== undefined) {
      if (!body.name.trim()) throw new BadRequestException('Chapter name cannot be empty.');
      update.name = body.name.trim();
    }
    if (body.description !== undefined) update.description = body.description.trim() || null;
    if (body.sequence !== undefined) {
      if (!Number.isInteger(body.sequence) || body.sequence < 1) {
        throw new BadRequestException('Sequence must be a positive integer.');
      }
      update.sequence = body.sequence;
    }
    if (body.is_active !== undefined) update.is_active = body.is_active;

    if (!Object.keys(update).length) {
      throw new BadRequestException('No chapter changes provided.');
    }

    const { data, error } = await this.db
      .from('chapters')
      .update(update)
      .eq('id', id)
      .select('id,curriculum_subject_id,name,description,sequence,is_active')
      .maybeSingle();

    if (error?.code === '23505') {
      throw new ConflictException('A chapter with this name already exists.');
    }
    if (error) await this.failOnError(error, 'Unable to update chapter.');
    if (!data) throw new NotFoundException('Chapter not found.');

    return data;
  }

  async createTopic(
    token: string,
    body: {
      chapter_id: string;
      name: string;
      description?: string;
      sequence?: number;
    },
  ) {
    await this.authorize(token);

    const name = body.name?.trim();
    if (!body.chapter_id || !name) {
      throw new BadRequestException('Chapter and topic name are required.');
    }

    const { data: chapter, error: chapterError } = await this.db
      .from('chapters')
      .select('id')
      .eq('id', body.chapter_id)
      .maybeSingle();

    if (chapterError) {
      await this.failOnError(chapterError, 'Unable to verify chapter.');
    }
    if (!chapter) throw new NotFoundException('Chapter not found.');

    const sequence = body.sequence ?? 1;
    if (!Number.isInteger(sequence) || sequence < 1) {
      throw new BadRequestException('Sequence must be a positive integer.');
    }

    const { data, error } = await this.db
      .from('topics')
      .insert({
        chapter_id: body.chapter_id,
        name,
        description: body.description?.trim() || null,
        sequence,
        is_active: true,
      })
      .select('id,chapter_id,name,description,sequence,is_active')
      .single();

    if (error?.code === '23505') {
      throw new ConflictException('This topic already exists in the chapter.');
    }
    if (error) await this.failOnError(error, 'Unable to create topic.');

    return data;
  }

  async updateTopic(
    token: string,
    id: string,
    body: {
      name?: string;
      description?: string;
      sequence?: number;
      is_active?: boolean;
    },
  ) {
    await this.authorize(token);

    const update: Record<string, any> = {};

    if (body.name !== undefined) {
      if (!body.name.trim()) throw new BadRequestException('Topic name cannot be empty.');
      update.name = body.name.trim();
    }
    if (body.description !== undefined) update.description = body.description.trim() || null;
    if (body.sequence !== undefined) {
      if (!Number.isInteger(body.sequence) || body.sequence < 1) {
        throw new BadRequestException('Sequence must be a positive integer.');
      }
      update.sequence = body.sequence;
    }
    if (body.is_active !== undefined) update.is_active = body.is_active;

    if (!Object.keys(update).length) {
      throw new BadRequestException('No topic changes provided.');
    }

    const { data, error } = await this.db
      .from('topics')
      .update(update)
      .eq('id', id)
      .select('id,chapter_id,name,description,sequence,is_active')
      .maybeSingle();

    if (error?.code === '23505') {
      throw new ConflictException('A topic with this name already exists in the chapter.');
    }
    if (error) await this.failOnError(error, 'Unable to update topic.');
    if (!data) throw new NotFoundException('Topic not found.');

    return data;
  }


  async getQuestions(
    token: string,
    filters: {
      examId?: string;
      curriculumId?: string;
      gradeId?: string;
      subjectId?: string;
      chapterId?: string;
      topicId?: string;
      status?: string;
      questionType?: string;
      difficulty?: string;
      sourceType?: string;
      ownership?: string;
      search?: string;
    },
  ) {
    await this.authorize(token);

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
        source_type,
        tags,
        created_at,
        question_topics(topic_id)
      `)
      .order('created_at', { ascending: false });

    if (filters.status) query = query.eq('status', filters.status);
    if (filters.questionType) {
      query = query.eq('question_type', filters.questionType.toUpperCase());
    }
    if (filters.difficulty) {
      query = query.eq('difficulty', filters.difficulty.toUpperCase());
    }
    if (filters.sourceType) {
      query = query.eq('source_type', filters.sourceType.toUpperCase());
    }
    if (filters.ownership === 'MASTER') {
      query = query.is('school_id', null);
    } else if (filters.ownership === 'SCHOOL') {
      query = query.not('school_id', 'is', null);
    }

    const { data, error } = await query;
    if (error) await this.failOnError(error, 'Unable to load questions.');

    const searchTerm = filters.search?.trim().toLowerCase() ?? '';
    const topicSet = matchingTopicIds ? new Set(matchingTopicIds) : null;

    return (data ?? []).filter((question: any) => {
      if (topicSet) {
        const hasTopic = question.question_topics?.some((link: any) =>
          topicSet.has(link.topic_id),
        );
        if (!hasTopic) return false;
      }

      if (searchTerm) {
        const textMatch = String(question.question_text ?? '')
          .toLowerCase()
          .includes(searchTerm);
        const tagMatch = Array.isArray(question.tags)
          ? question.tags.some((t: string) =>
              t.toLowerCase().includes(searchTerm),
            )
          : false;
        if (!textMatch && !tagMatch) return false;
      }

      return true;
    });
  }

  async getQuestion(token: string, id: string) {
    await this.authorize(token);

    const { data, error } = await this.db
      .from('questions')
      .select(`
        *,
        question_options(id,option_text,option_order,is_correct),
        question_answers(id,answer_text),
        question_topics(topic_id)
      `)
      .eq('id', id)
      .maybeSingle();

    if (error) await this.failOnError(error, 'Unable to load question.');
    if (!data) throw new NotFoundException('Question not found.');

    return data;
  }

  private validateQuestion(input: QuestionInput) {
    if (!input.question_text?.trim()) {
      throw new BadRequestException('Question text is required.');
    }

    const allowedTypes = [
      'SINGLE_CHOICE',
      'MULTIPLE_CHOICE',
      'NUMERICAL',
      'TRUE_FALSE',
    ];

    if (!allowedTypes.includes(input.question_type)) {
      throw new BadRequestException('Invalid question type.');
    }

    if (!['EASY', 'MEDIUM', 'HARD'].includes(input.difficulty)) {
      throw new BadRequestException('Invalid difficulty.');
    }

    if (
      input.marks !== undefined &&
      (!Number.isFinite(input.marks) || input.marks < 0)
    ) {
      throw new BadRequestException('Invalid marks.');
    }

    if (
      input.negative_marks !== undefined &&
      (!Number.isFinite(input.negative_marks) || input.negative_marks < 0)
    ) {
      throw new BadRequestException('Invalid negative marks.');
    }

    if (
      input.question_type === 'SINGLE_CHOICE' ||
      input.question_type === 'MULTIPLE_CHOICE' ||
      input.question_type === 'TRUE_FALSE'
    ) {
      const options = input.options ?? [];
      const correct = options.filter((option) => option.is_correct);

      if (
        input.question_type === 'TRUE_FALSE' &&
        options.length === 0 &&
        input.answer_text?.trim()
      ) {
        return;
      }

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
    } else if (!input.answer_text?.trim()) {
      throw new BadRequestException('An answer is required for this question type.');
    }
  }

  async createQuestion(token: string, input: QuestionInput) {
    const userId = await this.authorize(token);
    this.validateQuestion(input);

    const topicIds = [...new Set(input.topic_ids ?? [])];

    if (!topicIds.length) {
      throw new BadRequestException('Select at least one topic.');
    }

    const { data: topics, error: topicError } = await this.db
      .from('topics')
      .select('id')
      .in('id', topicIds);

    if (topicError) await this.failOnError(topicError, 'Unable to verify topics.');
    if (!topics || topics.length !== topicIds.length) {
      throw new BadRequestException('One or more selected topics are invalid.');
    }

    const { data: question, error } = await this.db
      .from('questions')
      .insert({
        question_text: input.question_text.trim(),
        question_type: input.question_type,
        difficulty: input.difficulty,
        source_type: input.source_type ?? 'VERIFIED',
        explanation: input.explanation ?? null,
        hint: input.hint ?? null,
        marks: input.marks ?? 1,
        negative_marks: input.negative_marks ?? 0,
        tags: input.tags ?? [],
        is_group_question: input.is_group_question ?? false,
        status: 'DRAFT',
        is_active: false,
        created_by: userId,
      })
      .select('id')
      .single();

    if (error) {
  console.error('Question creation failed:', error);
  throw new InternalServerErrorException(
    'Unable to create question.',
  );
}

if (!question) {
  throw new InternalServerErrorException(
    'Question was not returned after creation.',
  );
}

const questionId = question.id;
    try {
      if (input.options?.length) {
        const { error: optionError } = await this.db
          .from('question_options')
          .insert(
            input.options.map((option, index) => ({
              question_id: questionId,
              option_text: option.option_text.trim(),
              option_order: index + 1,
              is_correct: option.is_correct,
            })),
          );

        if (optionError) throw optionError;
      }

      if (input.answer_text?.trim()) {
        const { error: answerError } = await this.db
          .from('question_answers')
          .insert({
            question_id: questionId,
            answer_text: input.answer_text.trim(),
          });

        if (answerError) throw answerError;
      }

      const { error: linkError } = await this.db
        .from('question_topics')
        .insert(
          topicIds.map((topicId) => ({
            question_id: questionId,
            topic_id: topicId,
          })),
        );

      if (linkError) throw linkError;

      return { id: questionId, status: 'DRAFT' };
    } catch (saveError) {
      await this.db.from('questions').delete().eq('id', questionId);
      console.error('Question detail save failed:', saveError);
      throw new InternalServerErrorException(
        'Question could not be saved. Changes were rolled back.',
      );
    }
  }
    async bulkImportQuestions(token: string, questions: QuestionInput[]) {
    const userId = await this.authorize(token);

    if (!Array.isArray(questions) || questions.length === 0) {
      throw new BadRequestException('No questions provided for import.');
    }

    if (questions.length > 500) {
      throw new BadRequestException(
        'A maximum of 500 questions can be imported at once.',
      );
    }

    const allTopicIds = new Set<string>();

    for (let index = 0; index < questions.length; index++) {
      const question = questions[index];

      try {
        this.validateQuestion(question);
      } catch (error) {
        if (error instanceof BadRequestException) {
          throw new BadRequestException(
            `Row ${index + 2}: ${error.message}`,
          );
        }
        throw error;
      }

      const topicIds = [...new Set(question.topic_ids ?? [])];

      if (topicIds.length === 0) {
        throw new BadRequestException(
          `Row ${index + 2}: At least one topic is required.`,
        );
      }

      topicIds.forEach((id) => allTopicIds.add(id));

      question.topic_ids = topicIds;

      if (
        question.source_type &&
        ![
          'VERIFIED',
          'IMPORTED',
          'PREVIOUS_YEAR',
          'TEACHER_CREATED',
        ].includes(question.source_type)
      ) {
        throw new BadRequestException(
          `Row ${index + 2}: Invalid source type for bulk import.`,
        );
      }

      question.source_type = question.source_type ?? 'IMPORTED';
    }

    const topicIds = [...allTopicIds];

    const { data: topics, error: topicError } = await this.db
      .from('topics')
      .select('id')
      .in('id', topicIds);

    if (topicError) {
      await this.failOnError(
        topicError,
        'Unable to verify question topics.',
      );
    }

    if (!topics || topics.length !== topicIds.length) {
      throw new BadRequestException(
        'One or more uploaded questions contain invalid topic IDs.',
      );
    }

    const { data, error } = await this.db.rpc('bulk_import_questions', {
      p_questions: questions,
      p_created_by: userId,
    });

    if (error) {
      console.error('Bulk question import failed:', error);
      throw new BadRequestException(
        'Bulk import failed. No questions were imported. Please check the uploaded data.',
      );
    }

    return data;
  }

  async updateQuestion(token: string, id: string, input: QuestionInput) {
    await this.authorize(token);
    this.validateQuestion(input);

    const { data: existing, error: findError } = await this.db
      .from('questions')
      .select('id,status,version')
      .eq('id', id)
      .maybeSingle();

    if (findError) await this.failOnError(findError, 'Unable to find question.');
    if (!existing) throw new NotFoundException('Question not found.');
    if (existing.status === 'PUBLISHED') {
      throw new BadRequestException(
        'Published questions cannot be edited directly. Create a new version first.',
      );
    }

    const { error } = await this.db
      .from('questions')
      .update({
        question_text: input.question_text.trim(),
        question_type: input.question_type,
        difficulty: input.difficulty,
        source_type: input.source_type ?? 'VERIFIED',
        explanation: input.explanation ?? null,
        hint: input.hint ?? null,
        marks: input.marks ?? 1,
        negative_marks: input.negative_marks ?? 0,
        tags: input.tags ?? [],
        is_group_question: input.is_group_question ?? false,
      })
      .eq('id', id);

    if (error) await this.failOnError(error, 'Unable to update question.');

    if (Array.isArray(input.topic_ids)) {
      const topicIds = [...new Set(input.topic_ids)];
      if (!topicIds.length) {
        throw new BadRequestException('Select at least one topic.');
      }

      await this.db.from('question_topics').delete().eq('question_id', id);
      const { error: linkError } = await this.db
        .from('question_topics')
        .insert(
          topicIds.map((topicId) => ({
            question_id: id,
            topic_id: topicId,
          })),
        );
      if (linkError) await this.failOnError(linkError, 'Unable to update question topics.');
    }

    if (input.question_type === 'NUMERICAL') {
      await this.db.from('question_options').delete().eq('question_id', id);
      await this.db.from('question_answers').delete().eq('question_id', id);
      if (input.answer_text?.trim()) {
        const { error: answerError } = await this.db
          .from('question_answers')
          .insert({
            question_id: id,
            answer_text: input.answer_text.trim(),
          });
        if (answerError) await this.failOnError(answerError, 'Unable to update question answer.');
      }
    } else if (Array.isArray(input.options)) {
      await this.db.from('question_answers').delete().eq('question_id', id);
      await this.db.from('question_options').delete().eq('question_id', id);
      if (input.options.length) {
        const { error: optionError } = await this.db
          .from('question_options')
          .insert(
            input.options.map((option, index) => ({
              question_id: id,
              option_text: option.option_text.trim(),
              option_order: index + 1,
              is_correct: option.is_correct,
            })),
          );
        if (optionError) await this.failOnError(optionError, 'Unable to update question options.');
      }
    }

    return { id, updated: true };
  }

  async submitReview(token: string, id: string) {
    await this.authorize(token);

    const { data, error } = await this.db
      .from('questions')
      .update({ status: 'PENDING_REVIEW' })
      .eq('id', id)
      .eq('status', 'DRAFT')
      .select('id')
      .maybeSingle();

    if (error) await this.failOnError(error, 'Unable to submit question.');
    if (!data) {
      throw new BadRequestException('Only draft questions can be submitted.');
    }

    return { id, status: 'PENDING_REVIEW' };
  }

  async reviewQuestion(
    token: string,
    id: string,
    body: { decision: 'APPROVED' | 'REJECTED' | 'RETURNED'; comments?: string },
  ) {
    const userId = await this.authorize(token);

    if (!['APPROVED', 'REJECTED', 'RETURNED'].includes(body.decision)) {
      throw new BadRequestException('Invalid review decision.');
    }

    const { data: question, error: findError } = await this.db
      .from('questions')
      .select('id')
      .eq('id', id)
      .eq('status', 'PENDING_REVIEW')
      .maybeSingle();

    if (findError) await this.failOnError(findError, 'Unable to find question.');
    if (!question) throw new NotFoundException('Pending question not found.');

    const { error: reviewError } = await this.db
      .from('question_reviews')
      .insert({
        question_id: id,
        reviewer_id: userId,
        decision: body.decision,
        comments: body.comments ?? null,
      });

    if (reviewError) {
      await this.failOnError(reviewError, 'Unable to save review.');
    }

    const nextStatus =
      body.decision === 'APPROVED'
        ? 'APPROVED'
        : body.decision === 'REJECTED'
          ? 'REJECTED'
          : 'DRAFT';

    const { error } = await this.db
      .from('questions')
      .update({ status: nextStatus, reviewed_at: new Date().toISOString() })
      .eq('id', id);

    if (error) await this.failOnError(error, 'Unable to update review status.');

    return { id, status: nextStatus };
  }

  async publishQuestion(token: string, id: string) {
    await this.authorize(token);

    const { data, error } = await this.db
      .from('questions')
      .update({
        status: 'PUBLISHED',
        is_active: true,
        published_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('status', 'APPROVED')
      .select('id')
      .maybeSingle();

    if (error) await this.failOnError(error, 'Unable to publish question.');
    if (!data) {
      throw new BadRequestException(
        'Only approved questions can be published.',
      );
    }

    return { id, status: 'PUBLISHED' };
  }

  async archiveQuestion(token: string, id: string) {
    await this.authorize(token);

    const { data, error } = await this.db
      .from('questions')
      .update({
        status: 'ARCHIVED',
        is_active: false,
      })
      .eq('id', id)
      .select('id')
      .maybeSingle();

    if (error) await this.failOnError(error, 'Unable to archive question.');
    if (!data) throw new NotFoundException('Question not found.');

    return { id, status: 'ARCHIVED' };
  }

  async createQuestionVersion(token: string, id: string) {
    const userId = await this.authorize(token);

    const existing = await this.getQuestion(token, id);

    const { data: cloned, error: insertError } = await this.db
      .from('questions')
      .insert({
        question_text: existing.question_text,
        question_type: existing.question_type,
        difficulty: existing.difficulty,
        source_type: existing.source_type ?? 'VERIFIED',
        explanation: existing.explanation ?? null,
        hint: existing.hint ?? null,
        marks: existing.marks ?? 1,
        negative_marks: existing.negative_marks ?? 0,
        tags: existing.tags ?? [],
        is_group_question: existing.is_group_question ?? false,
        version: Number(existing.version ?? 1) + 1,
        status: 'DRAFT',
        is_active: false,
        created_by: userId,
      })
      .select('id')
      .single();

    if (insertError || !cloned) {
      await this.failOnError(insertError, 'Unable to create new question version.');
    }

    const newId = cloned!.id;

    try {
      if (existing.question_options?.length) {
        const { error: optErr } = await this.db.from('question_options').insert(
          existing.question_options.map((o: any) => ({
            question_id: newId,
            option_text: o.option_text,
            option_order: o.option_order,
            is_correct: o.is_correct,
          })),
        );
        if (optErr) throw optErr;
      }

      if (existing.question_answers?.length) {
        const { error: ansErr } = await this.db.from('question_answers').insert(
          existing.question_answers.map((a: any) => ({
            question_id: newId,
            answer_text: a.answer_text,
          })),
        );
        if (ansErr) throw ansErr;
      }

      if (existing.question_topics?.length) {
        const { error: topErr } = await this.db.from('question_topics').insert(
          existing.question_topics.map((t: any) => ({
            question_id: newId,
            topic_id: t.topic_id,
          })),
        );
        if (topErr) throw topErr;
      }

      return { id: newId, status: 'DRAFT' };
    } catch (err) {
      await this.db.from('questions').delete().eq('id', newId);
      await this.failOnError(err, 'Unable to clone question details.');
    }
  }

  async createExam(
    token: string,
    body: { name: string; code: string; description?: string },
  ) {
    await this.authorize(token);
    const name = body.name?.trim();
    const code = body.code?.trim().toUpperCase();
    if (!name || !code) {
      throw new BadRequestException('Exam name and code are required.');
    }

    const { data, error } = await this.db
      .from('exams')
      .insert({
        name,
        code,
        description: body.description?.trim() || null,
        is_active: true,
      })
      .select('id,name,code,description,is_active')
      .single();

    if (error?.code === '23505') {
      throw new ConflictException('An exam with this code already exists.');
    }
    if (error) await this.failOnError(error, 'Unable to create exam.');
    return data;
  }

  async updateExam(
    token: string,
    id: string,
    body: { name?: string; code?: string; description?: string; is_active?: boolean },
  ) {
    await this.authorize(token);
    const update: Record<string, any> = {};
    if (body.name !== undefined) {
      if (!body.name.trim()) throw new BadRequestException('Exam name cannot be empty.');
      update.name = body.name.trim();
    }
    if (body.code !== undefined) {
      if (!body.code.trim()) throw new BadRequestException('Exam code cannot be empty.');
      update.code = body.code.trim().toUpperCase();
    }
    if (body.description !== undefined) update.description = body.description.trim() || null;
    if (body.is_active !== undefined) update.is_active = body.is_active;

    if (!Object.keys(update).length) {
      throw new BadRequestException('No exam updates provided.');
    }

    const { data, error } = await this.db
      .from('exams')
      .update(update)
      .eq('id', id)
      .select('id,name,code,description,is_active')
      .maybeSingle();

    if (error?.code === '23505') {
      throw new ConflictException('An exam with this code already exists.');
    }
    if (error) await this.failOnError(error, 'Unable to update exam.');
    if (!data) throw new NotFoundException('Exam not found.');
    return data;
  }

  async createCurriculum(
    token: string,
    body: { exam_id: string; name: string; description?: string },
  ) {
    await this.authorize(token);
    const name = body.name?.trim();
    if (!body.exam_id || !name) {
      throw new BadRequestException('Exam and curriculum name are required.');
    }

    const { data, error } = await this.db
      .from('curricula')
      .insert({
        exam_id: body.exam_id,
        name,
        description: body.description?.trim() || null,
        is_active: true,
      })
      .select('id,exam_id,academic_level_id,name,description,is_active')
      .single();

    if (error?.code === '23505') {
      throw new ConflictException('This curriculum already exists for the exam.');
    }
    if (error) await this.failOnError(error, 'Unable to create curriculum.');
    return data;
  }

  async updateCurriculum(
    token: string,
    id: string,
    body: { name?: string; description?: string; is_active?: boolean },
  ) {
    await this.authorize(token);
    const update: Record<string, any> = {};
    if (body.name !== undefined) {
      if (!body.name.trim()) throw new BadRequestException('Curriculum name cannot be empty.');
      update.name = body.name.trim();
    }
    if (body.description !== undefined) update.description = body.description.trim() || null;
    if (body.is_active !== undefined) update.is_active = body.is_active;

    if (!Object.keys(update).length) {
      throw new BadRequestException('No curriculum updates provided.');
    }

    const { data, error } = await this.db
      .from('curricula')
      .update(update)
      .eq('id', id)
      .select('id,exam_id,academic_level_id,name,description,is_active')
      .maybeSingle();

    if (error) await this.failOnError(error, 'Unable to update curriculum.');
    if (!data) throw new NotFoundException('Curriculum not found.');
    return data;
  }

  async assignCurriculumGrade(
    token: string,
    curriculumId: string,
    body: { grade_id: string; sequence?: number },
  ) {
    await this.authorize(token);
    if (!body.grade_id) {
      throw new BadRequestException('Grade ID is required.');
    }

    const { data, error } = await this.db
      .from('curriculum_grades')
      .insert({
        curriculum_id: curriculumId,
        grade_id: body.grade_id,
        sequence: body.sequence ?? 1,
      })
      .select('id,curriculum_id,grade_id,sequence')
      .single();

    if (error?.code === '23505') {
      throw new ConflictException('This grade is already assigned to the curriculum.');
    }
    if (error) await this.failOnError(error, 'Unable to assign grade.');
    return data;
  }

  async removeCurriculumGrade(
    token: string,
    curriculumId: string,
    gradeId: string,
  ) {
    await this.authorize(token);

    const { error } = await this.db
      .from('curriculum_grades')
      .delete()
      .eq('curriculum_id', curriculumId)
      .eq('grade_id', gradeId);

    if (error) await this.failOnError(error, 'Unable to remove grade mapping.');
    return { deleted: true };
  }

  async updateSubjectMapping(
    token: string,
    mappingId: string,
    body: { name?: string; code?: string; sequence?: number; is_active?: boolean },
  ) {
    await this.authorize(token);

    const { data: mapping, error: findErr } = await this.db
      .from('curriculum_subjects')
      .select('id, subject_id')
      .eq('id', mappingId)
      .maybeSingle();

    if (findErr) await this.failOnError(findErr, 'Unable to find subject mapping.');
    if (!mapping) throw new NotFoundException('Subject mapping not found.');

    if (body.sequence !== undefined) {
      const { error: seqErr } = await this.db
        .from('curriculum_subjects')
        .update({ sequence: body.sequence })
        .eq('id', mappingId);
      if (seqErr) await this.failOnError(seqErr, 'Unable to update subject order.');
    }

    const subjectUpdate: Record<string, any> = {};
    if (body.name !== undefined) {
      if (!body.name.trim()) throw new BadRequestException('Subject name cannot be empty.');
      subjectUpdate.name = body.name.trim();
    }
    if (body.code !== undefined) {
      if (!body.code.trim()) throw new BadRequestException('Subject code cannot be empty.');
      subjectUpdate.code = body.code.trim().toUpperCase();
    }
    if (body.is_active !== undefined) {
      subjectUpdate.is_active = body.is_active;
    }

    if (Object.keys(subjectUpdate).length) {
      const { error: subErr } = await this.db
        .from('subjects')
        .update(subjectUpdate)
        .eq('id', mapping.subject_id);
      if (subErr) await this.failOnError(subErr, 'Unable to update subject.');
    }

    return { mappingId, updated: true };
  }

  async deleteSubjectMapping(token: string, mappingId: string) {
    await this.authorize(token);

    const { count } = await this.db
      .from('chapters')
      .select('id', { count: 'exact', head: true })
      .eq('curriculum_subject_id', mappingId);

    if ((count ?? 0) > 0) {
      throw new BadRequestException(
        'Cannot remove a subject mapping that still has chapters. Deactivate chapters first.',
      );
    }

    const { error } = await this.db
      .from('curriculum_subjects')
      .delete()
      .eq('id', mappingId);

    if (error) await this.failOnError(error, 'Unable to remove subject mapping.');
    return { deleted: true };
  }

  async getTopicIndex(token: string) {
    await this.authorize(token);

    const [examsRes, curriculaRes, gradesRes, subjectsRes, csRes, chaptersRes, topicsRes] =
      await Promise.all([
        this.db.from('exams').select('id, name, code').eq('is_active', true),
        this.db.from('curricula').select('id, exam_id, name').eq('is_active', true),
        this.db.from('grades').select('id, name, code, sequence').eq('is_active', true),
        this.db.from('subjects').select('id, name, code').eq('is_active', true),
        this.db.from('curriculum_subjects').select('id, curriculum_id, subject_id, grade_id'),
        this.db.from('chapters').select('id, curriculum_subject_id, name').eq('is_active', true),
        this.db.from('topics').select('id, chapter_id, name').eq('is_active', true),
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
      throw new InternalServerErrorException('Unable to load syllabus topic index.');
    }

    const examMap = new Map((examsRes.data ?? []).map((e: any) => [e.id, e]));
    const currMap = new Map((curriculaRes.data ?? []).map((c: any) => [c.id, c]));
    const gradeMap = new Map((gradesRes.data ?? []).map((g: any) => [g.id, g]));
    const subMap = new Map((subjectsRes.data ?? []).map((s: any) => [s.id, s]));
    const csMap = new Map((csRes.data ?? []).map((m: any) => [m.id, m]));
    const chMap = new Map((chaptersRes.data ?? []).map((ch: any) => [ch.id, ch]));

    return (topicsRes.data ?? [])
      .map((topic: any) => {
        const chapter = chMap.get(topic.chapter_id);
        const mapping = chapter ? csMap.get(chapter.curriculum_subject_id) : null;
        const subject = mapping ? subMap.get(mapping.subject_id) : null;
        const curriculum = mapping ? currMap.get(mapping.curriculum_id) : null;
        const exam = curriculum ? examMap.get(curriculum.exam_id) : null;
        const grade = mapping?.grade_id ? gradeMap.get(mapping.grade_id) : null;
        if (!chapter || !subject || !curriculum || !exam) return null;
        return {
          topic_id: topic.id,
          topic_name: topic.name,
          chapter_id: chapter.id,
          chapter_name: chapter.name,
          subject_id: subject.id,
          subject_name: subject.name,
          subject_code: subject.code,
          grade_id: grade?.id ?? null,
          grade_name: grade?.name ?? 'All Grades',
          grade_sequence: grade?.sequence ?? 0,
          curriculum_id: curriculum.id,
          curriculum_name: curriculum.name,
          exam_id: exam.id,
          exam_name: exam.name,
          exam_code: exam.code,
        };
      })
      .filter(Boolean);
  }

  async bulkImportSyllabus(
    token: string,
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
    }>,
  ) {
    await this.authorize(token);

    if (!Array.isArray(rows) || rows.length === 0) {
      throw new BadRequestException('No syllabus rows provided for import.');
    }
    if (rows.length > 1000) {
      throw new BadRequestException('Maximum 1,000 syllabus rows per import.');
    }

    const [
      examsRes,
      curriculaRes,
      gradesRes,
      cgRes,
      subjectsRes,
      csRes,
      chaptersRes,
      topicsRes,
    ] = await Promise.all([
      this.db.from('exams').select('id, name, code'),
      this.db.from('curricula').select('id, exam_id, name'),
      this.db.from('grades').select('id, name, code, sequence'),
      this.db.from('curriculum_grades').select('id, curriculum_id, grade_id, sequence'),
      this.db.from('subjects').select('id, exam_id, name, code'),
      this.db.from('curriculum_subjects').select('id, curriculum_id, subject_id, grade_id'),
      this.db.from('chapters').select('id, curriculum_subject_id, name, sequence'),
      this.db.from('topics').select('id, chapter_id, name, sequence'),
    ]);

    if (
      examsRes.error ||
      curriculaRes.error ||
      gradesRes.error ||
      cgRes.error ||
      subjectsRes.error ||
      csRes.error ||
      chaptersRes.error ||
      topicsRes.error
    ) {
      throw new InternalServerErrorException('Unable to load syllabus catalogs.');
    }

    const exams = [...(examsRes.data ?? [])];
    const curricula = [...(curriculaRes.data ?? [])];
    const grades = [...(gradesRes.data ?? [])];
    const currGrades = [...(cgRes.data ?? [])];
    const subjects = [...(subjectsRes.data ?? [])];
    const currSubjects = [...(csRes.data ?? [])];
    const chapters = [...(chaptersRes.data ?? [])];
    const topics = [...(topicsRes.data ?? [])];

    const stats = {
      processed: 0,
      createdExams: 0,
      createdCurricula: 0,
      createdSubjects: 0,
      createdChapters: 0,
      createdTopics: 0,
      skippedExistingTopics: 0,
    };

    const normalize = (v?: string) => String(v ?? '').trim().toLowerCase();
    const toCode = (v: string, max = 16) =>
      v
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, max) || 'ITEM';

    const matchGrade = (label: string) => {
      const needle = normalize(label);
      if (!needle) return null;
      const stripPrefix = (v: string) => v.replace(/^(?:class|grade)\s+/i, '');
      return (
        grades.find(
          (g: any) =>
            normalize(g.name) === needle ||
            normalize(g.code) === needle ||
            stripPrefix(normalize(g.name)) === stripPrefix(needle),
        ) ?? null
      );
    };

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const examLabel = row.exam_name?.trim() || row.exam_code?.trim();
      const examCodeInput = row.exam_code?.trim().toUpperCase();
      const subjectName = row.subject_name?.trim();
      const chapterName = row.chapter_name?.trim();
      const topicName = row.topic_name?.trim();

      if (!examLabel || !subjectName || !chapterName || !topicName) {
        throw new BadRequestException(
          `Row ${i + 2}: Exam, Subject, Chapter, and Topic are required.`,
        );
      }

      // 1. Exam
      let exam = exams.find(
        (e: any) =>
          (examCodeInput && normalize(e.code) === normalize(examCodeInput)) ||
          normalize(e.name) === normalize(examLabel) ||
          normalize(e.code) === normalize(examLabel),
      );
      if (!exam) {
        const code = examCodeInput || toCode(examLabel, 20);
        const { data: createdExam, error } = await this.db
          .from('exams')
          .insert({
            name: row.exam_name?.trim() || examLabel,
            code,
            is_active: true,
          })
          .select('id, name, code')
          .single();
        if (error || !createdExam) {
          throw new BadRequestException(
            `Row ${i + 2}: Unable to create exam "${examLabel}".`,
          );
        }
        exam = createdExam;
        exams.push(exam);
        stats.createdExams += 1;
      }

      // 2. Curriculum
      const curriculumName = row.curriculum_name?.trim() || `${exam.name} Main`;
      let curriculum = curricula.find(
        (c: any) =>
          c.exam_id === exam.id && normalize(c.name) === normalize(curriculumName),
      );
      if (!curriculum) {
        const { data: createdCurr, error } = await this.db
          .from('curricula')
          .insert({
            exam_id: exam.id,
            name: curriculumName,
            is_active: true,
          })
          .select('id, exam_id, name')
          .single();
        if (error || !createdCurr) {
          throw new BadRequestException(
            `Row ${i + 2}: Unable to create curriculum "${curriculumName}".`,
          );
        }
        curriculum = createdCurr;
        curricula.push(curriculum);
        stats.createdCurricula += 1;
      }

      // 3. Grades (supports comma/semicolon-separated multiple grades)
      const gradeRaw = row.grade_name?.trim() || row.grade_code?.trim() || '';
      const gradeLabels = gradeRaw
        .split(/[,;|]/)
        .map((s) => s.trim())
        .filter(Boolean);

      if (gradeLabels.length === 0) {
        throw new BadRequestException(
          `Row ${i + 2}: At least one Grade / Class is required.`,
        );
      }

      for (const gLabel of gradeLabels) {
        const grade = matchGrade(gLabel);
        if (!grade) {
          throw new BadRequestException(
            `Row ${i + 2}: Grade "${gLabel}" was not found in system grades.`,
          );
        }

        const cgExists = currGrades.find(
          (cg: any) =>
            cg.curriculum_id === curriculum.id && cg.grade_id === grade.id,
        );
        if (!cgExists) {
          const { data: createdCg, error: cgErr } = await this.db
            .from('curriculum_grades')
            .insert({
              curriculum_id: curriculum.id,
              grade_id: grade.id,
              sequence: grade.sequence ?? currGrades.length + 1,
            })
            .select('id, curriculum_id, grade_id, sequence')
            .single();
          if (cgErr) {
            throw new BadRequestException(
              `Row ${i + 2}: Unable to link grade "${grade.name}".`,
            );
          }
          if (createdCg) currGrades.push(createdCg);
        }

        // 4. Subject + CurriculumSubject mapping
        const subCode = row.subject_code?.trim().toUpperCase() || toCode(subjectName, 16);
        let subject = subjects.find(
          (s: any) =>
            s.exam_id === exam.id &&
            (normalize(s.code) === normalize(subCode) ||
              normalize(s.name) === normalize(subjectName)),
        );
        if (!subject) {
          const { data: createdSub, error: subErr } = await this.db
            .from('subjects')
            .insert({
              exam_id: exam.id,
              name: subjectName,
              code: subCode,
              display_order: subjects.filter((s: any) => s.exam_id === exam.id).length + 1,
              is_active: true,
            })
            .select('id, exam_id, name, code')
            .single();
          if (subErr || !createdSub) {
            throw new BadRequestException(
              `Row ${i + 2}: Unable to create subject "${subjectName}".`,
            );
          }
          subject = createdSub;
          subjects.push(subject);
          stats.createdSubjects += 1;
        }

        let cs = currSubjects.find(
          (m: any) =>
            m.curriculum_id === curriculum.id &&
            m.subject_id === subject.id &&
            m.grade_id === grade.id,
        );
        if (!cs) {
          const { data: createdCs, error: csErr } = await this.db
            .from('curriculum_subjects')
            .insert({
              curriculum_id: curriculum.id,
              subject_id: subject.id,
              grade_id: grade.id,
              sequence: currSubjects.length + 1,
            })
            .select('id, curriculum_id, subject_id, grade_id')
            .single();
          if (csErr || !createdCs) {
            throw new BadRequestException(
              `Row ${i + 2}: Unable to map subject "${subjectName}" to "${grade.name}".`,
            );
          }
          cs = createdCs;
          currSubjects.push(cs);
        }

        // 5. Chapter
        let chapter = chapters.find(
          (ch: any) =>
            ch.curriculum_subject_id === cs.id &&
            normalize(ch.name) === normalize(chapterName),
        );
        if (!chapter) {
          const seq =
            row.sequence && Number.isInteger(Number(row.sequence))
              ? Number(row.sequence)
              : chapters.filter((ch: any) => ch.curriculum_subject_id === cs.id)
                  .length + 1;
          const { data: createdCh, error: chErr } = await this.db
            .from('chapters')
            .insert({
              curriculum_subject_id: cs.id,
              name: chapterName,
              description: row.chapter_description?.trim() || null,
              sequence: seq,
              is_active: true,
            })
            .select('id, curriculum_subject_id, name, sequence')
            .single();
          if (chErr || !createdCh) {
            throw new BadRequestException(
              `Row ${i + 2}: Unable to create chapter "${chapterName}".`,
            );
          }
          chapter = createdCh;
          chapters.push(chapter);
          stats.createdChapters += 1;
        }

        // 6. Topic
        const topicExists = topics.find(
          (t: any) =>
            t.chapter_id === chapter.id &&
            normalize(t.name) === normalize(topicName),
        );
        if (topicExists) {
          stats.skippedExistingTopics += 1;
        } else {
          const seq =
            topics.filter((t: any) => t.chapter_id === chapter.id).length + 1;
          const { data: createdTopic, error: topErr } = await this.db
            .from('topics')
            .insert({
              chapter_id: chapter.id,
              name: topicName,
              description: row.topic_description?.trim() || null,
              sequence: seq,
              is_active: true,
            })
            .select('id, chapter_id, name, sequence')
            .single();
          if (topErr || !createdTopic) {
            throw new BadRequestException(
              `Row ${i + 2}: Unable to create topic "${topicName}".`,
            );
          }
          topics.push(createdTopic);
          stats.createdTopics += 1;
        }

        stats.processed += 1;
      }
    }

    return stats;
  }
}
