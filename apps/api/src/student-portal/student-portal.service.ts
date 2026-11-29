import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { SupabaseAdminService } from '../common/supabase-admin.service';

@Injectable()
export class StudentPortalService {
  constructor(private readonly supa: SupabaseAdminService) {}

  private get db() {
    return this.supa.db;
  }

  private async authorizeStudent(token: string) {
    const auth = await this.supa.authenticate(token, ['STUDENT']);
    return auth.userId;
  }

  private async getStudentSchoolContext(userId: string) {
    const { data: studentRecord } = await this.db
      .from('school_students')
      .select('id, school_id, full_name, roll_number, class_name, section, status')
      .eq('linked_user_id', userId)
      .maybeSingle();

    return studentRecord ?? null;
  }

  private async getAllowedExamsForStudent(
    userId: string,
    studentRecord: any | null,
  ) {
    const { data: allExams, error } = await this.db
      .from('exams')
      .select('id, name, code, description, is_active')
      .eq('is_active', true)
      .order('name');

    if (error) {
      throw new InternalServerErrorException('Unable to load exams.');
    }

    const activeExams = allExams ?? [];
    if (!studentRecord) return activeExams;

    const [classAccessRes, overridesRes] = await Promise.all([
      this.db
        .from('school_class_exam_access')
        .select('exam_id, section')
        .eq('school_id', studentRecord.school_id)
        .eq('class_name', studentRecord.class_name)
        .in('section', ['ALL', studentRecord.section]),
      this.db
        .from('school_student_exam_overrides')
        .select('exam_id, is_allowed')
        .eq('student_id', studentRecord.id),
    ]);

    const classRules = classAccessRes.data ?? [];
    const overrides = overridesRes.data ?? [];

    // If a school hasn't configured any class exam access rules or overrides yet, allow active exams.
    if (classRules.length === 0 && overrides.length === 0) {
      return activeExams;
    }

    const overrideMap = new Map<string, boolean>(
      overrides.map((o: any) => [o.exam_id, Boolean(o.is_allowed)]),
    );
    const classAllowedSet = new Set(classRules.map((r: any) => r.exam_id));

    return activeExams.filter((exam: any) => {
      if (overrideMap.has(exam.id)) return overrideMap.get(exam.id);
      return classAllowedSet.has(exam.id);
    });
  }

  async getProfile(token: string) {
    const userId = await this.authorizeStudent(token);

    const [profileRes, gradesRes, studentRecord, userRes] = await Promise.all([
      this.db
        .from('student_profiles')
        .select('user_id, preparation_path, grade_id, onboarding_completed')
        .eq('user_id', userId)
        .maybeSingle(),
      this.db
        .from('grades')
        .select('id, name, code, sequence, is_active')
        .eq('is_active', true)
        .order('sequence'),
      this.getStudentSchoolContext(userId),
      this.db.auth.admin.getUserById(userId),
    ]);

    if (profileRes.error || gradesRes.error) {
      throw new InternalServerErrorException('Unable to load student profile.');
    }

    const allowedExams = await this.getAllowedExamsForStudent(
      userId,
      studentRecord,
    );

    return {
      userId,
      fullName:
        studentRecord?.full_name ??
        userRes.data?.user?.user_metadata?.full_name ??
        userRes.data?.user?.email?.split('@')[0] ??
        'Student',
      profile: profileRes.data ?? {
        user_id: userId,
        preparation_path: null,
        grade_id: null,
        onboarding_completed: false,
      },
      schoolStudent: studentRecord,
      allowedExams,
      grades: gradesRes.data ?? [],
    };
  }

  async completeOnboarding(
    token: string,
    body: { preparation_path: string; grade_id: string },
  ) {
    const userId = await this.authorizeStudent(token);
    const path = body.preparation_path?.trim().toUpperCase();
    if (!path || !body.grade_id) {
      throw new BadRequestException(
        'Preparation path and grade are required.',
      );
    }

    const studentRecord = await this.getStudentSchoolContext(userId);
    const allowedExams = await this.getAllowedExamsForStudent(
      userId,
      studentRecord,
    );

    if (!allowedExams.some((e: any) => e.code.toUpperCase() === path)) {
      throw new ForbiddenException(
        'This preparation path is not enabled for your account.',
      );
    }

    const { data: existing } = await this.db
      .from('student_profiles')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle();

    if (existing) {
      const { error } = await this.db
        .from('student_profiles')
        .update({
          preparation_path: path,
          grade_id: body.grade_id,
          onboarding_completed: true,
        })
        .eq('user_id', userId);
      if (error) {
        throw new InternalServerErrorException('Unable to save onboarding.');
      }
    } else {
      const { error } = await this.db.from('student_profiles').insert({
        user_id: userId,
        preparation_path: path,
        grade_id: body.grade_id,
        onboarding_completed: true,
      });
      if (error) {
        throw new InternalServerErrorException('Unable to save onboarding.');
      }
    }

    return {
      preparation_path: path,
      grade_id: body.grade_id,
      onboarding_completed: true,
    };
  }

  async getSyllabus(token: string) {
    const userId = await this.authorizeStudent(token);

    const { data: profile, error: profErr } = await this.db
      .from('student_profiles')
      .select('preparation_path, grade_id, onboarding_completed')
      .eq('user_id', userId)
      .maybeSingle();

    if (profErr) {
      throw new InternalServerErrorException('Unable to load student profile.');
    }
    if (!profile?.onboarding_completed || !profile.preparation_path) {
      throw new ForbiddenException('Please complete student onboarding first.');
    }

    const { data: exam } = await this.db
      .from('exams')
      .select('id, name, code, description')
      .eq('code', profile.preparation_path)
      .eq('is_active', true)
      .maybeSingle();

    if (!exam) {
      throw new NotFoundException('Selected exam path is not active.');
    }

    const { data: curriculum } = await this.db
      .from('curricula')
      .select('id, name, description')
      .eq('exam_id', exam.id)
      .eq('is_active', true)
      .limit(1)
      .maybeSingle();

    if (!curriculum) {
      return { exam, curriculum: null, subjects: [] };
    }

    let csQuery = this.db
      .from('curriculum_subjects')
      .select(`
        id,
        sequence,
        grade_id,
        subject:subjects!inner(id, name, code, is_active)
      `)
      .eq('curriculum_id', curriculum.id)
      .eq('subject.is_active', true)
      .order('sequence');

    if (profile.grade_id) {
      csQuery = csQuery.or(`grade_id.is.null,grade_id.eq.${profile.grade_id}`);
    }

    const { data: mappings, error: mapErr } = await csQuery;
    if (mapErr) {
      throw new InternalServerErrorException('Unable to load subjects.');
    }

    const mappingIds = (mappings ?? []).map((m: any) => m.id);
    if (!mappingIds.length) {
      return { exam, curriculum, subjects: [] };
    }

    const { data: chapters, error: chErr } = await this.db
      .from('chapters')
      .select('id, curriculum_subject_id, name, description, sequence')
      .in('curriculum_subject_id', mappingIds)
      .eq('is_active', true)
      .order('sequence');

    if (chErr) {
      throw new InternalServerErrorException('Unable to load chapters.');
    }

    const chapterIds = (chapters ?? []).map((c: any) => c.id);
    const { data: topics } = chapterIds.length
      ? await this.db
          .from('topics')
          .select('id, chapter_id, name, description, sequence')
          .in('chapter_id', chapterIds)
          .eq('is_active', true)
          .order('sequence')
      : { data: [] };

    const topicIds = (topics ?? []).map((t: any) => t.id);
    const questionCountByTopic = new Map<string, number>();

    if (topicIds.length > 0) {
      const { data: qLinks } = await this.db
        .from('question_topics')
        .select('topic_id, questions!inner(id, is_active)')
        .in('topic_id', topicIds)
        .eq('questions.is_active', true);

      for (const link of qLinks ?? []) {
        questionCountByTopic.set(
          link.topic_id,
          (questionCountByTopic.get(link.topic_id) ?? 0) + 1,
        );
      }
    }

    const topicsByChapter = new Map<string, any[]>();
    for (const t of topics ?? []) {
      const arr = topicsByChapter.get(t.chapter_id) ?? [];
      arr.push({
        ...t,
        question_count: questionCountByTopic.get(t.id) ?? 0,
      });
      topicsByChapter.set(t.chapter_id, arr);
    }

    const chaptersByMapping = new Map<string, any[]>();
    for (const ch of chapters ?? []) {
      const arr = chaptersByMapping.get(ch.curriculum_subject_id) ?? [];
      arr.push({
        ...ch,
        topics: topicsByChapter.get(ch.id) ?? [],
      });
      chaptersByMapping.set(ch.curriculum_subject_id, arr);
    }

    const subjects = (mappings ?? []).map((m: any) => {
      const sub = Array.isArray(m.subject) ? m.subject[0] : m.subject;
      return {
        id: sub.id,
        mapping_id: m.id,
        name: sub.name,
        code: sub.code,
        sequence: m.sequence,
        chapters: chaptersByMapping.get(m.id) ?? [],
      };
    });

    return { exam, curriculum, subjects };
  }

  async getAvailableTests(token: string) {
    const userId = await this.authorizeStudent(token);
    const studentRecord = await this.getStudentSchoolContext(userId);

    const { data: profile } = await this.db
      .from('student_profiles')
      .select('preparation_path')
      .eq('user_id', userId)
      .maybeSingle();

    let curriculumIds: string[] = [];
    if (profile?.preparation_path) {
      const { data: exam } = await this.db
        .from('exams')
        .select('id')
        .eq('code', profile.preparation_path)
        .maybeSingle();
      if (exam) {
        const { data: currs } = await this.db
          .from('curricula')
          .select('id')
          .eq('exam_id', exam.id);
        curriculumIds = (currs ?? []).map((c: any) => c.id);
      }
    }

    let eligibleTests: any[] = [];

    if (studentRecord) {
      const { data: assignments } = await this.db
        .from('test_assignments')
        .select('test_id')
        .eq('school_id', studentRecord.school_id)
        .eq('class_name', studentRecord.class_name)
        .in('section', ['ALL', studentRecord.section]);

      const assignedTestIds = [
        ...new Set((assignments ?? []).map((a: any) => a.test_id)),
      ];

      if (assignedTestIds.length > 0) {
        const { data: schoolTests } = await this.db
          .from('tests')
          .select(
            'id, school_id, curriculum_id, name, description, test_type, duration_minutes, total_questions, total_marks, created_at',
          )
          .in('id', assignedTestIds)
          .eq('school_id', studentRecord.school_id)
          .eq('is_active', true);

        eligibleTests.push(...(schoolTests ?? []));
      }
    }

    if (curriculumIds.length > 0) {
      const { data: publicTests } = await this.db
        .from('tests')
        .select(
          'id, school_id, curriculum_id, name, description, test_type, duration_minutes, total_questions, total_marks, created_at',
        )
        .is('school_id', null)
        .in('curriculum_id', curriculumIds)
        .eq('is_active', true);

      eligibleTests.push(...(publicTests ?? []));
    }

    // Deduplicate & check student's attempts on each test
    const uniqueTests = Array.from(
      new Map(eligibleTests.map((t) => [t.id, t])).values(),
    );

    if (!uniqueTests.length) return [];

    const { data: attempts } = await this.db
      .from('attempts')
      .select(
        'id, test_id, status, score, submitted_at, results(percentage, correct_answers, incorrect_answers)',
      )
      .eq('student_id', userId)
      .in(
        'test_id',
        uniqueTests.map((t) => t.id),
      )
      .order('created_at', { ascending: false });

    const latestByTest = new Map<string, any>();
    for (const a of attempts ?? []) {
      if (!latestByTest.has(a.test_id)) {
        const res = Array.isArray(a.results) ? a.results[0] : a.results;
        latestByTest.set(a.test_id, {
          attemptId: a.id,
          status: a.status,
          score: a.score,
          submittedAt: a.submitted_at,
          percentage: res?.percentage ?? null,
        });
      }
    }

    return uniqueTests.map((t) => ({
      ...t,
      source: t.school_id ? 'SCHOOL' : 'PLATFORM',
      latestAttempt: latestByTest.get(t.id) ?? null,
    }));
  }

  async startTestAttempt(token: string, testId: string) {
    const userId = await this.authorizeStudent(token);
    const available = await this.getAvailableTests(token);
    const targetTest = available.find((t) => t.id === testId);

    if (!targetTest) {
      throw new ForbiddenException(
        'This test is not assigned or available for your account.',
      );
    }

    const { data: testQuestions, error: tqErr } = await this.db
      .from('test_questions')
      .select('question_id, question_order')
      .eq('test_id', testId)
      .order('question_order');

    if (tqErr || !testQuestions?.length) {
      throw new BadRequestException('This test has no questions configured.');
    }

    const questionIds = testQuestions.map((tq: any) => tq.question_id);

    const [questionsRes, optionsRes] = await Promise.all([
      this.db
        .from('questions')
        .select(
          'id, question_text, question_type, difficulty, marks, negative_marks, hint',
        )
        .in('id', questionIds),
      this.db
        .from('question_options')
        .select('id, question_id, option_text, option_order')
        .in('question_id', questionIds)
        .order('option_order'),
    ]);

    if (questionsRes.error || optionsRes.error) {
      throw new InternalServerErrorException('Unable to load test questions.');
    }

    const { data: attempt, error: attemptErr } = await this.db
      .from('attempts')
      .insert({
        test_id: testId,
        student_id: userId,
        status: 'IN_PROGRESS',
      })
      .select('id, test_id, started_at, status')
      .single();

    if (attemptErr || !attempt) {
      throw new InternalServerErrorException('Unable to start test attempt.');
    }

    const { data: createdAqs, error: aqErr } = await this.db
      .from('attempt_questions')
      .insert(
        testQuestions.map((tq: any) => ({
          attempt_id: attempt.id,
          question_id: tq.question_id,
          question_order: tq.question_order,
        })),
      )
      .select('id, question_id, question_order')
      .order('question_order');

    if (aqErr || !createdAqs) {
      await this.db.from('attempts').delete().eq('id', attempt.id);
      throw new InternalServerErrorException('Unable to prepare test questions.');
    }

    const qMap = new Map(
      (questionsRes.data ?? []).map((q: any) => [q.id, q]),
    );

    return {
      attempt,
      test: {
        id: targetTest.id,
        name: targetTest.name,
        duration_minutes: targetTest.duration_minutes,
        total_marks: targetTest.total_marks,
      },
      questions: createdAqs.map((aq: any) => {
        const q = qMap.get(aq.question_id);
        return {
          attemptQuestionId: aq.id,
          questionId: q.id,
          questionOrder: aq.question_order,
          questionText: q.question_text,
          questionType: q.question_type,
          difficulty: q.difficulty,
          marks: Number(q.marks ?? 1),
          negativeMarks: Number(q.negative_marks ?? 0),
          hint: q.hint,
          options: (optionsRes.data ?? [])
            .filter((o: any) => o.question_id === q.id)
            .map((o: any) => ({
              id: o.id,
              optionText: o.option_text,
              optionOrder: o.option_order,
            })),
        };
      }),
    };
  }

  async getAttemptReview(token: string, attemptId: string) {
    const userId = await this.authorizeStudent(token);

    const { data: attempt, error } = await this.db
      .from('attempts')
      .select(`
        id,
        test_id,
        topic_id,
        status,
        started_at,
        submitted_at,
        score,
        tests(id, name, test_type),
        topics(id, name),
        results(*)
      `)
      .eq('id', attemptId)
      .eq('student_id', userId)
      .maybeSingle();

    if (error) {
      throw new InternalServerErrorException('Unable to load attempt review.');
    }
    if (!attempt) throw new NotFoundException('Attempt not found.');
    if (attempt.status !== 'SUBMITTED') {
      throw new BadRequestException(
        'Solutions are available only after submitting the attempt.',
      );
    }

    const { data: aqs, error: aqErr } = await this.db
      .from('attempt_questions')
      .select('id, question_id, question_order')
      .eq('attempt_id', attemptId)
      .order('question_order');

    if (aqErr || !aqs) {
      throw new InternalServerErrorException('Unable to load attempt questions.');
    }

    const qIds = aqs.map((item: any) => item.question_id);
    const aqIds = aqs.map((item: any) => item.id);

    const [questionsRes, optionsRes, answersConfigRes, studentAnswersRes] =
      await Promise.all([
        this.db
          .from('questions')
          .select(
            'id, question_text, question_type, difficulty, explanation, hint, marks, negative_marks',
          )
          .in('id', qIds),
        this.db
          .from('question_options')
          .select('id, question_id, option_text, option_order, is_correct')
          .in('question_id', qIds)
          .order('option_order'),
        this.db
          .from('question_answers')
          .select('question_id, answer_text')
          .in('question_id', qIds),
        this.db
          .from('student_answers')
          .select(
            'attempt_question_id, selected_option_id, answer_text, is_correct, marks_awarded, time_taken_seconds',
          )
          .in('attempt_question_id', aqIds),
      ]);

    const qMap = new Map(
      (questionsRes.data ?? []).map((q: any) => [q.id, q]),
    );
    const ansConfigMap = new Map(
      (answersConfigRes.data ?? []).map((a: any) => [a.question_id, a.answer_text]),
    );
    const stuAnsMap = new Map(
      (studentAnswersRes.data ?? []).map((sa: any) => [
        sa.attempt_question_id,
        sa,
      ]),
    );

    const items = aqs.map((aq: any) => {
      const q = qMap.get(aq.question_id);
      const stuAns = stuAnsMap.get(aq.id);
      const opts = (optionsRes.data ?? []).filter(
        (o: any) => o.question_id === aq.question_id,
      );
      const correctOpt = opts.find((o: any) => o.is_correct) ?? null;
      const selectedOpt =
        opts.find((o: any) => o.id === stuAns?.selected_option_id) ?? null;

      return {
        attemptQuestionId: aq.id,
        questionId: aq.question_id,
        questionOrder: aq.question_order,
        questionText: q?.question_text ?? '',
        questionType: q?.question_type ?? 'SINGLE_CHOICE',
        difficulty: q?.difficulty ?? 'MEDIUM',
        explanation: q?.explanation ?? null,
        hint: q?.hint ?? null,
        marks: Number(q?.marks ?? 1),
        negativeMarks: Number(q?.negative_marks ?? 0),
        options: opts.map((o: any) => ({
          id: o.id,
          optionText: o.option_text,
          optionOrder: o.option_order,
          isCorrect: Boolean(o.is_correct),
        })),
        selectedOptionId: stuAns?.selected_option_id ?? null,
        selectedOptionText: selectedOpt?.option_text ?? null,
        submittedAnswerText: stuAns?.answer_text ?? null,
        correctOptionId: correctOpt?.id ?? null,
        correctOptionText: correctOpt?.option_text ?? null,
        correctAnswerText: ansConfigMap.get(aq.question_id) ?? null,
        isCorrect: stuAns ? Boolean(stuAns.is_correct) : null,
        marksAwarded: Number(stuAns?.marks_awarded ?? 0),
        timeTakenSeconds: Number(stuAns?.time_taken_seconds ?? 0),
      };
    });

    const result = Array.isArray(attempt.results)
      ? attempt.results[0]
      : attempt.results;

    return {
      attempt: {
        id: attempt.id,
        status: attempt.status,
        startedAt: attempt.started_at,
        submittedAt: attempt.submitted_at,
        score: Number(attempt.score ?? 0),
        title:
          (attempt.tests as any)?.name ??
          (attempt.topics as any)?.name ??
          'Practice Session',
      },
      result: result ?? null,
      items,
    };
  }

  async getPerformance(token: string) {
    const userId = await this.authorizeStudent(token);

    const [attemptsRes, studyRes] = await Promise.all([
      this.db
        .from('attempts')
        .select(`
          id,
          test_id,
          topic_id,
          status,
          started_at,
          submitted_at,
          score,
          tests(name, test_type),
          topics(name),
          results(total_questions, attempted_questions, correct_answers, incorrect_answers, skipped_questions, total_score, percentage)
        `)
        .eq('student_id', userId)
        .eq('status', 'SUBMITTED')
        .order('submitted_at', { ascending: false }),
      this.db
        .from('study_sessions')
        .select('started_at, duration_seconds')
        .eq('user_id', userId)
        .not('duration_seconds', 'is', null),
    ]);

    if (attemptsRes.error) {
      throw new InternalServerErrorException('Unable to load performance.');
    }

    const attempts = attemptsRes.data ?? [];
    let totalCorrect = 0;
    let totalAttempted = 0;
    let pctSum = 0;
    let pctCount = 0;

    const scoreTrend = attempts.slice(0, 10).map((a: any) => {
      const res = Array.isArray(a.results) ? a.results[0] : a.results;
      const pct = Number(res?.percentage ?? 0);
      return {
        attemptId: a.id,
        title:
          (a.tests as any)?.name ??
          (a.topics as any)?.name ??
          'Practice Session',
        submittedAt: a.submitted_at,
        percentage: pct,
        score: Number(a.score ?? 0),
      };
    });

    for (const a of attempts) {
      const res = Array.isArray(a.results) ? a.results[0] : a.results;
      if (res) {
        totalCorrect += Number(res.correct_answers ?? 0);
        totalAttempted += Number(res.attempted_questions ?? 0);
        pctSum += Number(res.percentage ?? 0);
        pctCount += 1;
      }
    }

    const todayStr = new Date().toISOString().split('T')[0];
    let todaySeconds = 0;
    let totalSeconds = 0;
    for (const s of studyRes.data ?? []) {
      const sec = Number(s.duration_seconds ?? 0);
      totalSeconds += sec;
      if (String(s.started_at).startsWith(todayStr)) {
        todaySeconds += sec;
      }
    }

    // Topic-level accuracy from attempt_questions -> question_topics
    const attemptIds = attempts.map((a: any) => a.id);
    const topicPerformance: Array<{
      topicId: string;
      topicName: string;
      attempted: number;
      correct: number;
      accuracyPercent: number;
    }> = [];

    if (attemptIds.length > 0) {
      const { data: aqRows } = await this.db
        .from('attempt_questions')
        .select('id, question_id')
        .in('attempt_id', attemptIds);

      if (aqRows?.length) {
        const aqIds = aqRows.map((r: any) => r.id);
        const qIds = [...new Set(aqRows.map((r: any) => r.question_id))];

        const [saRes, qtRes] = await Promise.all([
          this.db
            .from('student_answers')
            .select('attempt_question_id, is_correct')
            .in('attempt_question_id', aqIds),
          this.db
            .from('question_topics')
            .select('question_id, topic_id, topics(name)')
            .in('question_id', qIds),
        ]);

        const ansByAq = new Map(
          (saRes.data ?? []).map((s: any) => [s.attempt_question_id, s]),
        );
        const topicsByQ = new Map<string, Array<{ id: string; name: string }>>();
        for (const row of qtRes.data ?? []) {
          const tName = (row.topics as any)?.name ?? 'Topic';
          const list = topicsByQ.get(row.question_id) ?? [];
          list.push({ id: row.topic_id, name: tName });
          topicsByQ.set(row.question_id, list);
        }

        const topicAgg = new Map<
          string,
          { topicId: string; topicName: string; attempted: number; correct: number }
        >();

        for (const aq of aqRows) {
          const sa = ansByAq.get(aq.id);
          if (!sa) continue;
          for (const t of topicsByQ.get(aq.question_id) ?? []) {
            const agg = topicAgg.get(t.id) ?? {
              topicId: t.id,
              topicName: t.name,
              attempted: 0,
              correct: 0,
            };
            agg.attempted += 1;
            if (sa.is_correct) agg.correct += 1;
            topicAgg.set(t.id, agg);
          }
        }

        for (const agg of topicAgg.values()) {
          topicPerformance.push({
            ...agg,
            accuracyPercent: agg.attempted
              ? Math.round((agg.correct / agg.attempted) * 100)
              : 0,
          });
        }
        topicPerformance.sort((a, b) => a.accuracyPercent - b.accuracyPercent);
      }
    }

    return {
      summary: {
        submittedAttempts: attempts.length,
        averagePercentage: pctCount
          ? Number((pctSum / pctCount).toFixed(1))
          : 0,
        overallAccuracy: totalAttempted
          ? Math.round((totalCorrect / totalAttempted) * 100)
          : 0,
        todayStudyMinutes: Math.floor(todaySeconds / 60),
        totalStudyMinutes: Math.floor(totalSeconds / 60),
      },
      scoreTrend,
      topicPerformance,
    };
  }
}
