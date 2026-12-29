
import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { SupabaseAdminService } from '../common/supabase-admin.service';
import { RewardsService } from '../rewards/rewards.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class PracticeAttemptsService {
  private readonly db: SupabaseClient;

  constructor(
    config: ConfigService,
    private readonly supa: SupabaseAdminService,
    private readonly rewards: RewardsService,
    private readonly notifications: NotificationsService,
  ) {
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
      throw new UnauthorizedException('Please log in first.');
    }

    const { data, error } = await this.db.auth.getUser(token);

    if (error || !data.user) {
      throw new UnauthorizedException('Your login session is invalid.');
    }

    const userId = data.user.id;

    const { data: roles, error: roleError } = await this.db
      .from('user_roles')
      .select('roles!inner(name)')
      .eq('user_id', userId);

    if (roleError) {
      throw new InternalServerErrorException('Unable to verify your role.');
    }

    const isStudent = (roles ?? []).some(
      (row: any) => row.roles?.name === 'STUDENT',
    );

    if (!isStudent) {
      throw new ForbiddenException('Student access is required.');
    }

    return userId;
  }

  private async getOwnedAttempt(attemptId: string, userId: string) {
    const { data: attempt, error } = await this.db
      .from('attempts')
      .select('id, test_id, student_id, status, started_at')
      .eq('id', attemptId)
      .eq('student_id', userId)
      .maybeSingle();

    if (error) {
      throw new InternalServerErrorException('Unable to load this attempt.');
    }

    if (!attempt) {
      throw new NotFoundException('Attempt not found.');
    }

    if (attempt.status !== 'IN_PROGRESS') {
      throw new BadRequestException('This attempt is already closed.');
    }

    return attempt;
  }


  async start(
    token: string,
    input: {
      testId?: string;
      questionIds?: string[];
      topicId?: string;
      chapterId?: string;
      subjectId?: string;
      autoMix?: boolean;
      difficulty?: string;
      limit?: number;
      pyqOnly?: boolean;
      pyqYear?: number;
      pyqExam?: string;
      pyqPaper?: string;
    },
  ) {
    const userId = await this.authorize(token);
    const access = await this.supa.getStudentAccessState(userId);
    if (!access.hasFullAccess) {
      throw new ForbiddenException(
        'SUBSCRIPTION_REQUIRED: An active subscription is required to start practice sessions. Use your free demo tests or subscribe to unlock all features.',
      );
    }

    const isPyqMode = Boolean(
      input?.pyqOnly || input?.pyqYear != null || input?.pyqExam || input?.pyqPaper,
    );
    const isAutoPractice = Boolean(
      input?.topicId ||
        input?.chapterId ||
        input?.subjectId ||
        input?.autoMix ||
        isPyqMode,
    );

    if (!input || (!isAutoPractice && !input.testId)) {
      throw new BadRequestException(
        'A practice topic, chapter, subject, or test is required.',
      );
    }

    if (isAutoPractice && input.testId) {
      throw new BadRequestException(
        'Choose either automatic practice or a specific test.',
      );
    }

    let questionIds: string[] = [];
    let test: any = null;
    let topic: any = null;

    // -----------------------------------------
    // AUTOMATIC SELF-PACED PRACTICE GENERATOR
    // (Topic / Chapter / Subject / Grade Mix)
    // -----------------------------------------
    if (isAutoPractice) {
      const limit = Number(input.limit ?? 20);

      if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
        throw new BadRequestException(
          'Question limit must be between 1 and 100.',
        );
      }

      const allowedDifficulties = ['EASY', 'MEDIUM', 'HARD'];

      if (
        input.difficulty &&
        !allowedDifficulties.includes(input.difficulty.toUpperCase())
      ) {
        throw new BadRequestException('Invalid question difficulty.');
      }

      // 1. Load the student's academic profile.
      const { data: profile, error: profileError } = await this.db
        .from('student_profiles')
        .select('preparation_path, grade_id, onboarding_completed')
        .eq('user_id', userId)
        .maybeSingle();

      if (profileError) {
        throw new InternalServerErrorException(
          'Unable to verify your academic profile.',
        );
      }

      if (
        !profile ||
        !profile.onboarding_completed ||
        !profile.preparation_path ||
        !profile.grade_id
      ) {
        throw new ForbiddenException(
          'Please complete your student onboarding first.',
        );
      }

      // 2. Match the student's preparation path to an active exam.
      const { data: exam, error: examError } = await this.db
        .from('exams')
        .select('id, code, name')
        .eq('code', profile.preparation_path)
        .eq('is_active', true)
        .maybeSingle();

      if (examError) {
        throw new InternalServerErrorException(
          'Unable to verify your preparation path.',
        );
      }

      if (!exam) {
        throw new ForbiddenException(
          'Your preparation path is currently unavailable.',
        );
      }

      // 3. Find all active curricula for this exam.
      const { data: curricula, error: curriculumError } = await this.db
        .from('curricula')
        .select('id, name')
        .eq('exam_id', exam.id)
        .eq('is_active', true);

      if (curriculumError) {
        throw new InternalServerErrorException(
          'Unable to load your curriculum.',
        );
      }

      if (!curricula || curricula.length === 0) {
        throw new ForbiddenException(
          'No active curriculum is available for your preparation path.',
        );
      }

      // 4 & 5. In PYQ mode, include all grades of the exam so Year papers and topic divisions across grades work;
      // in regular grade-locked practice, require grade mapping.
      let csQuery = this.db
        .from('curriculum_subjects')
        .select('id, subject_id');

      if (isPyqMode) {
        csQuery = csQuery.in(
          'curriculum_id',
          curricula.map((c: any) => c.id),
        );
      } else {
        const { data: gradeMappings, error: gradeError } = await this.db
          .from('curriculum_grades')
          .select('curriculum_id')
          .in(
            'curriculum_id',
            curricula.map((c: any) => c.id),
          )
          .eq('grade_id', profile.grade_id);

        if (gradeError) {
          throw new InternalServerErrorException(
            'Unable to verify your grade.',
          );
        }

        if (!gradeMappings || gradeMappings.length === 0) {
          throw new ForbiddenException(
            'This curriculum is not available for your grade.',
          );
        }

        csQuery = csQuery
          .in(
            'curriculum_id',
            gradeMappings.map((g: any) => g.curriculum_id),
          )
          .or(`grade_id.is.null,grade_id.eq.${profile.grade_id}`);
      }

      if (input.subjectId) {
        csQuery = csQuery.eq('subject_id', input.subjectId);
      }

      const { data: subjectMappings, error: mappingError } = await csQuery;
      if (mappingError) {
        throw new InternalServerErrorException(
          'Unable to verify your subject mapping.',
        );
      }

      const validMappingIds = (subjectMappings ?? []).map((m: any) => m.id);
      if (!validMappingIds.length) {
        throw new ForbiddenException(
          'No subjects are available for your current grade.',
        );
      }

      let targetTopicIds: string[] = [];

      if (input.topicId) {
        const { data: requestedTopic, error: topicError } = await this.db
          .from('topics')
          .select('id, name, chapter_id, is_active')
          .eq('id', input.topicId)
          .eq('is_active', true)
          .maybeSingle();

        if (topicError) {
          throw new InternalServerErrorException('Unable to load this topic.');
        }
        if (!requestedTopic) {
          throw new NotFoundException('Active topic not found.');
        }

        const { data: chapter, error: chapterError } = await this.db
          .from('chapters')
          .select('id, name, curriculum_subject_id')
          .eq('id', requestedTopic.chapter_id)
          .eq('is_active', true)
          .maybeSingle();

        if (chapterError || !chapter) {
          throw new ForbiddenException('This topic is not available.');
        }
        if (!validMappingIds.includes(chapter.curriculum_subject_id)) {
          throw new ForbiddenException(
            'This topic does not belong to your curriculum or grade.',
          );
        }

        if (isPyqMode) {
          const { data: allExamChapters } = await this.db
            .from('chapters')
            .select('id, name')
            .in('curriculum_subject_id', validMappingIds)
            .eq('is_active', true);

          const matchingChIds = (allExamChapters ?? [])
            .filter(
              (c: any) =>
                String(c.name ?? '').trim().toLowerCase() ===
                String(chapter.name ?? '').trim().toLowerCase(),
            )
            .map((c: any) => c.id);

          const { data: matchingTopics } = matchingChIds.length
            ? await this.db
                .from('topics')
                .select('id, name')
                .in('chapter_id', matchingChIds)
                .eq('is_active', true)
            : { data: [] };

          targetTopicIds = (matchingTopics ?? [])
            .filter(
              (t: any) =>
                String(t.name ?? '').trim().toLowerCase() ===
                String(requestedTopic.name ?? '').trim().toLowerCase(),
            )
            .map((t: any) => t.id);

          if (!targetTopicIds.length) targetTopicIds = [requestedTopic.id];
          topic = {
            id: requestedTopic.id,
            name: requestedTopic.name,
            chapterName: chapter.name,
          };
        } else {
          topic = {
            id: requestedTopic.id,
            name: requestedTopic.name,
            chapterName: chapter.name,
          };
          targetTopicIds = [requestedTopic.id];
        }
      } else if (input.chapterId) {
        const { data: chapter, error: chapterError } = await this.db
          .from('chapters')
          .select('id, name, curriculum_subject_id')
          .eq('id', input.chapterId)
          .eq('is_active', true)
          .maybeSingle();

        if (chapterError || !chapter) {
          throw new NotFoundException('Active chapter not found.');
        }
        if (!validMappingIds.includes(chapter.curriculum_subject_id)) {
          throw new ForbiddenException(
            'This chapter does not belong to your curriculum or grade.',
          );
        }

        if (isPyqMode) {
          const { data: allExamChapters } = await this.db
            .from('chapters')
            .select('id, name')
            .in('curriculum_subject_id', validMappingIds)
            .eq('is_active', true);

          const matchingChIds = (allExamChapters ?? [])
            .filter(
              (c: any) =>
                String(c.name ?? '').trim().toLowerCase() ===
                String(chapter.name ?? '').trim().toLowerCase(),
            )
            .map((c: any) => c.id);

          const { data: chapterTopics } = await this.db
            .from('topics')
            .select('id')
            .in('chapter_id', matchingChIds.length ? matchingChIds : [chapter.id])
            .eq('is_active', true);

          targetTopicIds = (chapterTopics ?? []).map((t: any) => t.id);
        } else {
          const { data: chapterTopics } = await this.db
            .from('topics')
            .select('id')
            .eq('chapter_id', chapter.id)
            .eq('is_active', true);

          targetTopicIds = (chapterTopics ?? []).map((t: any) => t.id);
        }
        topic = {
          id: null,
          name: chapter.name,
          chapterName: chapter.name,
        };
      } else {
        const { data: chapters } = await this.db
          .from('chapters')
          .select('id')
          .in('curriculum_subject_id', validMappingIds)
          .eq('is_active', true);

        const chapterIds = (chapters ?? []).map((c: any) => c.id);
        if (chapterIds.length > 0) {
          const { data: scopeTopics } = await this.db
            .from('topics')
            .select('id')
            .in('chapter_id', chapterIds)
            .eq('is_active', true);
          targetTopicIds = (scopeTopics ?? []).map((t: any) => t.id);
        }
        topic = {
          id: null,
          name: isPyqMode
            ? input.pyqPaper?.trim()
              ? `${input.pyqExam || exam.name} ${input.pyqYear ?? ''} (${input.pyqPaper.trim()})`
              : input.pyqYear
                ? `${input.pyqExam || exam.name} ${input.pyqYear} PYQs`
                : input.subjectId
                  ? 'Subject PYQs'
                  : `${exam.name} Previous Year Questions`
            : input.subjectId
              ? 'Subject Practice'
              : `${exam.name} Practice Mix`,
          chapterName: null,
        };
      }

      if (!targetTopicIds.length) {
        throw new BadRequestException(
          'No active topics are available for this selection yet.',
        );
      }

      // 8. Fetch question IDs linked to matching topics.
      const { data: topicQuestions, error: topicQuestionsError } =
        await this.db
          .from('question_topics')
          .select('question_id')
          .in('topic_id', targetTopicIds);

      if (topicQuestionsError) {
        throw new InternalServerErrorException(
          'Unable to load practice questions.',
        );
      }

      questionIds = [
        ...new Set(
          (topicQuestions ?? []).map((row: any) => row.question_id),
        ),
      ];

      if (!questionIds.length) {
        throw new BadRequestException(
          'No questions have been added to this selection yet.',
        );
      }

      // Check student's school so school-specific questions from other schools are excluded.
      const { data: studentRecord } = await this.db
        .from('school_students')
        .select('school_id')
        .eq('linked_user_id', userId)
        .eq('status', 'ACTIVE')
        .maybeSingle();

      // 9. Load active eligible questions, then shuffle and take up to `limit`.
      let questionQuery = this.db
        .from('questions')
        .select('id, school_id')
        .in('id', questionIds)
        .eq('is_active', true);

      if (isPyqMode) {
        questionQuery = questionQuery
          .eq('source_type', 'PREVIOUS_YEAR')
          .eq('status', 'PUBLISHED')
          .is('school_id', null);
        if (input.pyqYear != null) {
          questionQuery = questionQuery.eq('pyq_year', Number(input.pyqYear));
        }
        if (input.pyqExam?.trim()) {
          questionQuery = questionQuery.eq('pyq_exam', input.pyqExam.trim());
        }
        if (input.pyqPaper?.trim()) {
          questionQuery = questionQuery.eq('pyq_paper', input.pyqPaper.trim());
        }
      } else if (studentRecord?.school_id) {
        questionQuery = questionQuery.or(
          `school_id.is.null,school_id.eq.${studentRecord.school_id}`,
        );
      } else {
        questionQuery = questionQuery.is('school_id', null);
      }

      if (input.difficulty) {
        questionQuery = questionQuery.eq(
          'difficulty',
          input.difficulty.toUpperCase(),
        );
      }

      const { data: eligibleQuestions, error: questionError } =
        await questionQuery;

      if (questionError) {
        throw new InternalServerErrorException(
          'Unable to load practice questions.',
        );
      }

      if (!eligibleQuestions?.length) {
        throw new BadRequestException(
          'No active questions are available for this selection and difficulty.',
        );
      }

      const pool = eligibleQuestions.map((q: any) => q.id);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      questionIds = pool.slice(0, limit);
    }

    // -----------------------------------------
    // EXISTING TEST-BASED PRACTICE
    // -----------------------------------------
    else {
      if (!Array.isArray(input.questionIds)) {
        throw new BadRequestException(
          'Question IDs are required for test practice.',
        );
      }

      questionIds = [...new Set(input.questionIds)].filter(Boolean);

      if (!questionIds.length || questionIds.length > 100) {
        throw new BadRequestException(
          'Choose between 1 and 100 questions.',
        );
      }

      const { data: activeTest, error: testError } = await this.db
        .from('tests')
        .select('id, name, test_type, is_active, duration_minutes')
        .eq('id', input.testId)
        .eq('is_active', true)
        .maybeSingle();

      if (testError) {
        throw new InternalServerErrorException(
          'Unable to load the practice test.',
        );
      }

      if (!activeTest || activeTest.test_type !== 'PRACTICE') {
        throw new NotFoundException(
          'Active practice test not found.',
        );
      }

      test = activeTest;
    }

    // -----------------------------------------
    // LOAD QUESTIONS
    // -----------------------------------------
    const { data: questions, error: questionError } = await this.db
      .from('questions')
      .select(`
        id,
        question_text,
        question_type,
        difficulty,
        source_type,
        pyq_year,
        pyq_exam,
        pyq_paper,
        marks,
        negative_marks,
        hint
      `)
      .in('id', questionIds)
      .eq('is_active', true);

    if (questionError) {
      throw new InternalServerErrorException(
        'Unable to load questions.',
      );
    }

    if (!questions || questions.length !== questionIds.length) {
      throw new BadRequestException(
        'Some selected questions are unavailable.',
      );
    }

    // -----------------------------------------
    // CREATE ATTEMPT
    // -----------------------------------------
    const { data: attempt, error: attemptError } = await this.db
      .from('attempts')
      .insert({
        test_id: test?.id ?? null,
        topic_id: topic?.id ?? null,
        student_id: userId,
        status: 'IN_PROGRESS',
      })
      .select('id, test_id, topic_id, started_at, status')
      .single();

    if (attemptError || !attempt) {
      throw new InternalServerErrorException(
        'Unable to start your attempt.',
      );
    }

    const attemptQuestionRows = questionIds.map(
      (questionId, index) => ({
        attempt_id: attempt.id,
        question_id: questionId,
        question_order: index + 1,
      }),
    );

    const { error: insertQuestionsError } = await this.db
      .from('attempt_questions')
      .insert(attemptQuestionRows);

    if (insertQuestionsError) {
      await this.db
        .from('attempts')
        .delete()
        .eq('id', attempt.id);

      throw new InternalServerErrorException(
        'Unable to prepare the questions for this attempt.',
      );
    }

    // -----------------------------------------
    // LOAD OPTIONS
    // -----------------------------------------
    const { data: options, error: optionsError } = await this.db
      .from('question_options')
      .select('id, question_id, option_text, option_order')
      .in('question_id', questionIds)
      .order('option_order', { ascending: true });

    if (optionsError) {
      throw new InternalServerErrorException(
        'Unable to load question options.',
      );
    }

    const { data: attemptQuestions, error: aqError } = await this.db
      .from('attempt_questions')
      .select('id, question_id, question_order')
      .eq('attempt_id', attempt.id)
      .order('question_order', { ascending: true });

    if (aqError || !attemptQuestions) {
      throw new InternalServerErrorException(
        'Unable to prepare your attempt.',
      );
    }

    return {
      attempt,
      test: test
        ? {
            id: test.id,
            name: test.name,
            duration_minutes: test.duration_minutes,
          }
        : null,
      topic,
      questions: attemptQuestions.map((aq: any) => {
        const question = questions.find(
          (q: any) => q.id === aq.question_id,
        );

        if (!question) {
          throw new InternalServerErrorException(
            'A selected question could not be loaded.',
          );
        }

        return {
          attemptQuestionId: aq.id,
          questionId: question.id,
          questionOrder: aq.question_order,
          questionText: question.question_text,
          questionType: question.question_type,
          difficulty: question.difficulty,
          sourceType: question.source_type ?? null,
          pyqYear: question.pyq_year ?? null,
          pyqExam: question.pyq_exam ?? null,
          pyqPaper: question.pyq_paper ?? null,
          marks: question.marks,
          negativeMarks: question.negative_marks,
          hint: question.hint,
          options: (options ?? [])
            .filter(
              (option: any) =>
                option.question_id === question.id,
            )
            .map((option: any) => ({
              id: option.id,
              optionText: option.option_text,
              optionOrder: option.option_order,
            })),
        };
      }),
    };
  }



  async saveAnswer(
    token: string,
    attemptId: string,
    input: {
      attemptQuestionId: string;
      selectedOptionId?: string;
      answerText?: string;
      timeTakenSeconds?: number;
    },
  ) {
    const userId = await this.authorize(token);
    const access = await this.supa.getStudentAccessState(userId);
    if (!access.hasFullAccess) {
      throw new ForbiddenException(
        'SUBSCRIPTION_REQUIRED: An active subscription is required to start practice sessions. Use your free demo tests or subscribe to unlock all features.',
      );
    }
    const attempt = await this.getOwnedAttempt(attemptId, userId);

    if (!input?.attemptQuestionId) {
      throw new BadRequestException('Question reference is required.');
    }

    if (
      !input.selectedOptionId &&
      !input.answerText?.trim()
    ) {
      throw new BadRequestException('Please provide an answer.');
    }

    const { data: attemptQuestion, error: aqError } = await this.db
      .from('attempt_questions')
      .select('id, question_id')
      .eq('id', input.attemptQuestionId)
      .eq('attempt_id', attemptId)
      .maybeSingle();

    if (aqError || !attemptQuestion) {
      throw new NotFoundException('Question does not belong to this attempt.');
    }

    let isCorrect = false;

    if (input.selectedOptionId) {
      const { data: option, error: optionError } = await this.db
        .from('question_options')
        .select('id, is_correct')
        .eq('id', input.selectedOptionId)
        .eq('question_id', attemptQuestion.question_id)
        .maybeSingle();

      if (optionError || !option) {
        throw new BadRequestException('Invalid answer option.');
      }

      isCorrect = option.is_correct === true;
    } else {
      const { data: answers, error: answerError } = await this.db
        .from('question_answers')
        .select('answer_text')
        .eq('question_id', attemptQuestion.question_id);

      if (answerError) {
        throw new InternalServerErrorException('Unable to evaluate your answer.');
      }

      const submitted = input.answerText!.trim().toLowerCase();

      isCorrect = (answers ?? []).some(
        (answer: any) =>
          answer.answer_text?.trim().toLowerCase() === submitted,
      );
    }

    const { data: question, error: questionError } = await this.db
      .from('questions')
      .select('marks, negative_marks, explanation')
      .eq('id', attemptQuestion.question_id)
      .single();

    if (questionError || !question) {
      throw new InternalServerErrorException('Unable to evaluate this question.');
    }

    const marks = Number(question.marks ?? 1);
    const negativeMarks = Number(question.negative_marks ?? 0);
    const marksAwarded = isCorrect ? marks : -negativeMarks;

    const { error: saveError } = await this.db
      .from('student_answers')
      .upsert(
        {
          attempt_question_id: attemptQuestion.id,
          selected_option_id: input.selectedOptionId ?? null,
          answer_text: input.answerText?.trim() ?? null,
          is_correct: isCorrect,
          marks_awarded: marksAwarded,
          time_taken_seconds:
            input.timeTakenSeconds == null
              ? null
              : Math.max(0, Math.floor(input.timeTakenSeconds)),
          answered_at: new Date().toISOString(),
        },
        { onConflict: 'attempt_question_id' },
      );

    if (saveError) {
      throw new InternalServerErrorException('Unable to save your answer.');
    }

    return {
      saved: true,
      isCorrect,
      marksAwarded,
      explanation: question.explanation ?? null,
    };
  }

  async submit(token: string, attemptId: string) {
    const userId = await this.authorize(token);
    const access = await this.supa.getStudentAccessState(userId);
    if (!access.hasFullAccess) {
      throw new ForbiddenException(
        'SUBSCRIPTION_REQUIRED: An active subscription is required to start practice sessions. Use your free demo tests or subscribe to unlock all features.',
      );
    }
    const attempt = await this.getOwnedAttempt(attemptId, userId);

    const { data: attemptQuestions, error: aqError } = await this.db
      .from('attempt_questions')
      .select('id, question_id')
      .eq('attempt_id', attemptId);

    if (aqError || !attemptQuestions) {
      throw new InternalServerErrorException('Unable to calculate your result.');
    }

    const { data: answers, error: answersError } = await this.db
      .from('student_answers')
      .select('attempt_question_id, is_correct, marks_awarded')
      .in(
        'attempt_question_id',
        attemptQuestions.map((item: any) => item.id),
      );

    if (answersError) {
      throw new InternalServerErrorException('Unable to calculate your answers.');
    }

    const answerRows = answers ?? [];
    const attempted = answerRows.length;
    const correct = answerRows.filter((a: any) => a.is_correct === true).length;
    const incorrect = answerRows.filter((a: any) => a.is_correct === false).length;
    const skipped = attemptQuestions.length - attempted;
    const totalScore = answerRows.reduce(
      (sum: number, answer: any) => sum + Number(answer.marks_awarded ?? 0),
      0,
    );

    const { data: questionRows, error: questionError } = await this.db
      .from('questions')
      .select('marks')
      .in(
        'id',
        attemptQuestions.map((item: any) => item.question_id),
      );

    if (questionError) {
      throw new InternalServerErrorException('Unable to calculate total marks.');
    }

    const maximumScore = (questionRows ?? []).reduce(
      (sum: number, question: any) => sum + Number(question.marks ?? 1),
      0,
    );

    const percentage =
      maximumScore > 0
        ? Number(((totalScore / maximumScore) * 100).toFixed(2))
        : 0;

    const { error: updateError } = await this.db
      .from('attempts')
      .update({
        status: 'SUBMITTED',
        submitted_at: new Date().toISOString(),
        score: totalScore,
      })
      .eq('id', attemptId)
      .eq('student_id', userId)
      .eq('status', 'IN_PROGRESS');

    if (updateError) {
      throw new InternalServerErrorException('Unable to submit your attempt.');
    }

    const result = {
      attempt_id: attemptId,
      total_questions: attemptQuestions.length,
      attempted_questions: attempted,
      correct_answers: correct,
      incorrect_answers: incorrect,
      skipped_questions: skipped,
      total_score: totalScore,
      percentage,
    };

    const { error: resultError } = await this.db
      .from('results')
      .upsert(result, { onConflict: 'attempt_id' });

    if (resultError) {
      throw new InternalServerErrorException('Unable to save your result.');
    }

    // Evaluate B2C achievement badges & auto-rewards strictly after verified submit
    const rewardOutcome = await this.rewards
      .evaluateStudentAchievements(userId, attemptId)
      .catch((err) => {
        console.error('Achievement evaluation failed:', err);
        return { evaluated: false, newlyEarnedBadges: [] };
      });

    if (attempt.test_id) {
      this.notifications
        .notifyUsers({
          userIds: [userId],
          roleTarget: 'STUDENT',
          category: 'TEST_RESULT',
          title: 'Test Result Graded',
          body: `You scored ${percentage}% (${correct}/${attemptQuestions.length} correct). Open Review & Analysis to inspect your answers.`,
          actionUrl: `/history/${attemptId}`,
          metadata: { attemptId, testId: attempt.test_id, percentage },
          dedupeKeyPrefix: `test-result:${attemptId}`,
        })
        .catch(() => {});
    }

    return {
      ...result,
      newlyEarnedBadges: rewardOutcome.newlyEarnedBadges ?? [],
    };
  }

  async getAttempt(token: string, attemptId: string) {
    const userId = await this.authorize(token);
    const access = await this.supa.getStudentAccessState(userId);
    if (!access.hasFullAccess) {
      throw new ForbiddenException(
        'SUBSCRIPTION_REQUIRED: An active subscription is required to start practice sessions. Use your free demo tests or subscribe to unlock all features.',
      );
    }

    const { data: attempt, error } = await this.db
      .from('attempts')
      .select('id, test_id, started_at, submitted_at, status, score')
      .eq('id', attemptId)
      .eq('student_id', userId)
      .maybeSingle();

    if (error) {
      throw new InternalServerErrorException('Unable to load your attempt.');
    }

    if (!attempt) {
      throw new NotFoundException('Attempt not found.');
    }

    const { data: result } = await this.db
      .from('results')
      .select('*')
      .eq('attempt_id', attemptId)
      .maybeSingle();

    return { attempt, result };
  }

  async history(token: string) {
    const userId = await this.authorize(token);
    const access = await this.supa.getStudentAccessState(userId);
    if (!access.hasFullAccess) {
      throw new ForbiddenException(
        'SUBSCRIPTION_REQUIRED: An active subscription is required to start practice sessions. Use your free demo tests or subscribe to unlock all features.',
      );
    }

    const { data, error } = await this.db
      .from('attempts')
      .select(`
        id,
        test_id,
        topic_id,
        started_at,
        submitted_at,
        status,
        score,
        tests(name, test_type),
        topics(name),
        results(total_questions, attempted_questions, correct_answers,
          incorrect_answers, skipped_questions, total_score, percentage)
      `)
      .eq('student_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new InternalServerErrorException('Unable to load attempt history.');
    }

    return data ?? [];
  }
}
