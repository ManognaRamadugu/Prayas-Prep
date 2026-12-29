import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { SupabaseAdminService } from '../common/supabase-admin.service';
import { RewardsService } from '../rewards/rewards.service';

@Injectable()
export class StudentPortalService {
  constructor(
    private readonly supa: SupabaseAdminService,
    private readonly rewards: RewardsService,
  ) {}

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

  async ensureB2cStudentRole(token: string) {
    const auth = await this.supa.authenticate(token);
    if (auth.roles.length > 0) {
      return { roles: auth.roles };
    }

    if (auth.email?.toLowerCase().endsWith('@students.prayasprep.invalid')) {
      throw new ForbiddenException(
        'School student accounts must be activated via your school code.',
      );
    }

    const [membershipRes, schoolStudentRes, studentRoleRes, userRes] =
      await Promise.all([
        this.db
          .from('school_memberships')
          .select('id')
          .eq('user_id', auth.userId)
          .limit(1),
        this.db
          .from('school_students')
          .select('id')
          .eq('linked_user_id', auth.userId)
          .limit(1),
        this.db.from('roles').select('id').eq('name', 'STUDENT').maybeSingle(),
        this.db.auth.admin.getUserById(auth.userId),
      ]);

    if (
      (membershipRes.data?.length ?? 0) > 0 ||
      (schoolStudentRes.data?.length ?? 0) > 0
    ) {
      throw new ForbiddenException(
        'School-linked accounts require administrator role assignment.',
      );
    }

    const studentRoleId = studentRoleRes.data?.id;
    if (!studentRoleId) {
      throw new InternalServerErrorException('STUDENT role is not configured.');
    }

    const meta = userRes.data?.user?.user_metadata ?? {};
    await this.db.from('profiles').upsert(
      {
        id: auth.userId,
        full_name: meta.full_name ?? auth.email?.split('@')[0] ?? 'Student',
        avatar_url: meta.avatar_url ?? null,
      },
      { onConflict: 'id', ignoreDuplicates: true },
    );

    await this.db.from('student_profiles').upsert(
      { user_id: auth.userId },
      { onConflict: 'user_id', ignoreDuplicates: true },
    );

    const { error: roleInsertErr } = await this.db
      .from('user_roles')
      .insert({ user_id: auth.userId, role_id: studentRoleId });

    if (roleInsertErr && roleInsertErr.code !== '23505') {
      throw new InternalServerErrorException(
        'Unable to assign STUDENT role.',
      );
    }

    return { roles: ['STUDENT'] };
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

    const [allowedExams, access] = await Promise.all([
      this.getAllowedExamsForStudent(userId, studentRecord),
      this.supa.getStudentAccessState(userId),
    ]);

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
      learnerType: studentRecord ? 'SCHOOL' : 'INDIVIDUAL',
      access,
      allowedExams,
      grades: gradesRes.data ?? [],
    };
  }

  async completeOnboarding(
    token: string,
    body: {
      preparation_path: string;
      grade_id: string;
      demoCompleted?: boolean;
    },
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
      .select('user_id, demo_tests_used')
      .eq('user_id', userId)
      .maybeSingle();

    const shouldMarkFirstDemo =
      Boolean(body.demoCompleted) &&
      !studentRecord &&
      Number(existing?.demo_tests_used ?? 0) === 0;

    if (existing) {
      const { error } = await this.db
        .from('student_profiles')
        .update({
          preparation_path: path,
          grade_id: body.grade_id,
          onboarding_completed: true,
          ...(shouldMarkFirstDemo ? { demo_tests_used: 1 } : {}),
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
        ...(shouldMarkFirstDemo ? { demo_tests_used: 1 } : {}),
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
    const access = await this.supa.getStudentAccessState(userId);
    if (!access.hasFullAccess) {
      throw new ForbiddenException(
        'SUBSCRIPTION_REQUIRED: An active subscription is required to access the full syllabus.',
      );
    }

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

    const { data: allCurricula } = await this.db
      .from('curricula')
      .select('id, name, description')
      .eq('exam_id', exam.id)
      .eq('is_active', true)
      .order('created_at', { ascending: true });

    const curriculaList = allCurricula ?? [];
    if (curriculaList.length === 0) {
      return { exam, curriculum: null, subjects: [] };
    }

    let targetCurricula = curriculaList;
    if (profile.grade_id && curriculaList.length > 1) {
      const { data: gradeCurrs } = await this.db
        .from('curriculum_grades')
        .select('curriculum_id')
        .in(
          'curriculum_id',
          curriculaList.map((c: any) => c.id),
        )
        .eq('grade_id', profile.grade_id);

      const mappedCurrIds = new Set(
        (gradeCurrs ?? []).map((g: any) => g.curriculum_id),
      );
      if (mappedCurrIds.size > 0) {
        targetCurricula = curriculaList.filter((c: any) =>
          mappedCurrIds.has(c.id),
        );
      }
    }

    const curriculum = targetCurricula[0] ?? curriculaList[0];

    let csQuery = this.db
      .from('curriculum_subjects')
      .select(`
        id,
        sequence,
        grade_id,
        subject:subjects!inner(id, name, code, is_active)
      `)
      .in(
        'curriculum_id',
        targetCurricula.map((c: any) => c.id),
      )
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

    const studentRecord = await this.getStudentSchoolContext(userId);
    const topicIds = (topics ?? []).map((t: any) => t.id);
    const questionCountByTopic = new Map<string, number>();

    if (topicIds.length > 0) {
      const { data: qLinks } = await this.db
        .from('question_topics')
        .select('topic_id, questions!inner(id, is_active, school_id)')
        .in('topic_id', topicIds)
        .eq('questions.is_active', true);

      for (const link of qLinks ?? []) {
        const qObj = Array.isArray((link as any).questions)
          ? (link as any).questions[0]
          : (link as any).questions;
        const qSchoolId = qObj?.school_id ?? null;
        if (qSchoolId && qSchoolId !== studentRecord?.school_id) {
          continue;
        }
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

    const subjectMap = new Map<string, any>();
    for (const m of mappings ?? []) {
      const sub = Array.isArray((m as any).subject)
        ? (m as any).subject[0]
        : (m as any).subject;
      if (!sub?.id) continue;
      const chaptersForMapping = chaptersByMapping.get(m.id) ?? [];
      const existing = subjectMap.get(sub.id);
      if (existing) {
        existing.chapters.push(...chaptersForMapping);
      } else {
        subjectMap.set(sub.id, {
          id: sub.id,
          mapping_id: m.id,
          name: sub.name,
          code: sub.code,
          sequence: m.sequence,
          chapters: [...chaptersForMapping],
        });
      }
    }
    const subjects = Array.from(subjectMap.values());

    return { exam, curriculum, subjects };
  }

  async getPyqCatalog(token: string) {
    const userId = await this.authorizeStudent(token);
    const access = await this.supa.getStudentAccessState(userId);

    const { data: profile } = await this.db
      .from('student_profiles')
      .select('preparation_path, grade_id, onboarding_completed')
      .eq('user_id', userId)
      .maybeSingle();

    if (!profile?.onboarding_completed || !profile?.preparation_path) {
      return {
        hasFullAccess: access.hasFullAccess,
        exam: null,
        totalPyqs: 0,
        years: [],
        subjects: [],
      };
    }

    const { data: exam } = await this.db
      .from('exams')
      .select('id, name, code, description')
      .eq('code', profile.preparation_path)
      .eq('is_active', true)
      .maybeSingle();

    if (!exam) {
      return {
        hasFullAccess: access.hasFullAccess,
        exam: null,
        totalPyqs: 0,
        years: [],
        subjects: [],
      };
    }

    const { data: curricula } = await this.db
      .from('curricula')
      .select('id, name')
      .eq('exam_id', exam.id)
      .eq('is_active', true);

    const currIds = (curricula ?? []).map((c: any) => c.id);
    if (!currIds.length || !access.hasFullAccess) {
      return {
        hasFullAccess: access.hasFullAccess,
        exam,
        totalPyqs: 0,
        years: [],
        subjects: [],
      };
    }

    const { data: mappings } = await this.db
      .from('curriculum_subjects')
      .select('id, sequence, subject:subjects!inner(id, name, code, is_active)')
      .in('curriculum_id', currIds)
      .eq('subject.is_active', true)
      .order('sequence');

    const mappingIds = (mappings ?? []).map((m: any) => m.id);
    if (!mappingIds.length) {
      return {
        hasFullAccess: access.hasFullAccess,
        exam,
        totalPyqs: 0,
        years: [],
        subjects: [],
      };
    }

    const { data: chapters } = await this.db
      .from('chapters')
      .select('id, curriculum_subject_id, name, sequence')
      .in('curriculum_subject_id', mappingIds)
      .eq('is_active', true)
      .order('sequence');

    const chapterIds = (chapters ?? []).map((c: any) => c.id);
    const { data: topics } = chapterIds.length
      ? await this.db
          .from('topics')
          .select('id, chapter_id, name, sequence')
          .in('chapter_id', chapterIds)
          .eq('is_active', true)
          .order('sequence')
      : { data: [] };

    const topicIds = (topics ?? []).map((t: any) => t.id);
    if (!topicIds.length) {
      return {
        hasFullAccess: access.hasFullAccess,
        exam,
        totalPyqs: 0,
        years: [],
        subjects: [],
      };
    }

    const { data: qLinks, error: qLinksErr } = await this.db
      .from('question_topics')
      .select(
        'topic_id, questions!inner(id, source_type, pyq_year, pyq_exam, pyq_paper, is_active, status, school_id)',
      )
      .in('topic_id', topicIds)
      .eq('questions.source_type', 'PREVIOUS_YEAR')
      .eq('questions.is_active', true)
      .eq('questions.status', 'PUBLISHED')
      .is('questions.school_id', null);

    if (
      qLinksErr &&
      (qLinksErr.code === '42703' ||
        String(qLinksErr.message ?? '').includes('pyq_year'))
    ) {
      throw new BadRequestException(
        'PYQ database columns are missing. Run supabase/migrations/20261222000000_previous_year_questions.sql in Supabase SQL Editor.',
      );
    }

    // Map hierarchy: topicId -> { topic, chapter, subject }
    const mappingSubjectMap = new Map<string, { id: string; name: string; code: string; sequence: number }>();
    for (const m of mappings ?? []) {
      const sub = Array.isArray((m as any).subject) ? (m as any).subject[0] : (m as any).subject;
      if (sub?.id) {
        mappingSubjectMap.set(m.id, {
          id: sub.id,
          name: sub.name,
          code: sub.code,
          sequence: m.sequence ?? 1,
        });
      }
    }
    const chapterMap = new Map((chapters ?? []).map((c: any) => [c.id, c]));
    const topicMap = new Map((topics ?? []).map((t: any) => [t.id, t]));

    const uniquePyqQuestionIds = new Set<string>();
    const yearGroups = new Map<
      number,
      {
        year: number;
        questionIds: Set<string>;
        papers: Map<string, { pyqExam: string; pyqPaper: string | null; questionIds: Set<string> }>;
      }
    >();

    // Subject -> Chapter -> Topic tree (implicit division from uploaded PYQs)
    const subjectAgg = new Map<
      string,
      {
        id: string;
        name: string;
        code: string;
        sequence: number;
        questionIds: Set<string>;
        chapters: Map<
          string,
          {
            id: string;
            name: string;
            sequence: number;
            questionIds: Set<string>;
            topics: Map<
              string,
              {
                id: string;
                name: string;
                sequence: number;
                questionIds: Set<string>;
                years: Set<number>;
              }
            >;
          }
        >;
      }
    >();

    for (const link of qLinks ?? []) {
      const qObj = Array.isArray((link as any).questions)
        ? (link as any).questions[0]
        : (link as any).questions;
      const t = topicMap.get(link.topic_id);
      const ch = t ? chapterMap.get(t.chapter_id) : null;
      const sub = ch ? mappingSubjectMap.get(ch.curriculum_subject_id) : null;
      if (!qObj?.id || !t || !ch || !sub) continue;

      uniquePyqQuestionIds.add(qObj.id);

      if (qObj.pyq_year != null) {
        const yr = Number(qObj.pyq_year);
        const yEntry = yearGroups.get(yr) ?? {
          year: yr,
          questionIds: new Set<string>(),
          papers: new Map(),
        };
        yEntry.questionIds.add(qObj.id);
        const pExam = String(qObj.pyq_exam || exam.name);
        const pPaper = qObj.pyq_paper ? String(qObj.pyq_paper) : null;
        const pKey = `${pExam}::${pPaper ?? ''}`;
        const pEntry = yEntry.papers.get(pKey) ?? {
          pyqExam: pExam,
          pyqPaper: pPaper,
          questionIds: new Set<string>(),
        };
        pEntry.questionIds.add(qObj.id);
        yEntry.papers.set(pKey, pEntry);
        yearGroups.set(yr, yEntry);
      }

      const sEntry = subjectAgg.get(sub.id) ?? {
        id: sub.id,
        name: sub.name,
        code: sub.code,
        sequence: sub.sequence,
        questionIds: new Set<string>(),
        chapters: new Map(),
      };
      sEntry.questionIds.add(qObj.id);

      // Merge chapters with the same name across grade mappings of the same exam
      const cKey = ch.name.trim().toLowerCase();
      const cEntry = sEntry.chapters.get(cKey) ?? {
        id: ch.id,
        name: ch.name,
        sequence: ch.sequence ?? 1,
        questionIds: new Set<string>(),
        topics: new Map(),
      };
      cEntry.questionIds.add(qObj.id);

      const tKey = t.name.trim().toLowerCase();
      const tEntry = cEntry.topics.get(tKey) ?? {
        id: t.id,
        name: t.name,
        sequence: t.sequence ?? 1,
        questionIds: new Set<string>(),
        years: new Set<number>(),
      };
      tEntry.questionIds.add(qObj.id);
      if (qObj.pyq_year != null) tEntry.years.add(Number(qObj.pyq_year));

      cEntry.topics.set(tKey, tEntry);
      sEntry.chapters.set(cKey, cEntry);
      subjectAgg.set(sub.id, sEntry);
    }

    const years = Array.from(yearGroups.values())
      .map((y) => ({
        year: y.year,
        questionCount: y.questionIds.size,
        papers: Array.from(y.papers.values()).map((p) => ({
          pyqExam: p.pyqExam,
          pyqPaper: p.pyqPaper,
          questionCount: p.questionIds.size,
        })),
      }))
      .sort((a, b) => b.year - a.year);

    const subjects = Array.from(subjectAgg.values())
      .sort((a, b) => a.sequence - b.sequence || a.name.localeCompare(b.name))
      .map((s) => ({
        id: s.id,
        name: s.name,
        code: s.code,
        pyqCount: s.questionIds.size,
        chapters: Array.from(s.chapters.values())
          .sort((a, b) => a.sequence - b.sequence || a.name.localeCompare(b.name))
          .map((c) => ({
            id: c.id,
            name: c.name,
            pyqCount: c.questionIds.size,
            topics: Array.from(c.topics.values())
              .sort((a, b) => a.sequence - b.sequence || a.name.localeCompare(b.name))
              .map((t) => ({
                id: t.id,
                name: t.name,
                pyqCount: t.questionIds.size,
                years: Array.from(t.years).sort((a, b) => b - a),
              })),
          })),
      }));

    return {
      hasFullAccess: access.hasFullAccess,
      exam,
      totalPyqs: uniquePyqQuestionIds.size,
      years,
      subjects,
    };
  }

  async getAvailableTests(token: string) {
    const userId = await this.authorizeStudent(token);
    const access = await this.supa.getStudentAccessState(userId);
    if (!access.hasFullAccess) {
      return [];
    }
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

      if (assignedTestIds.length > 0 && (!profile?.preparation_path || curriculumIds.length > 0)) {
        let schoolTestsQuery = this.db
          .from('tests')
          .select(
            'id, school_id, curriculum_id, name, description, test_type, duration_minutes, total_questions, total_marks, created_at',
          )
          .in('id', assignedTestIds)
          .eq('school_id', studentRecord.school_id)
          .eq('is_active', true);

        if (curriculumIds.length > 0) {
          schoolTestsQuery = schoolTestsQuery.in('curriculum_id', curriculumIds);
        }

        const { data: schoolTests } = await schoolTestsQuery;
        eligibleTests.push(...(schoolTests ?? []));
      }
    }

    // Platform tests (school_id IS NULL) are reserved for individual (B2C) learners;
    // school (B2B) students strictly see tests assigned by their school.
    if (!studentRecord && curriculumIds.length > 0) {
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
    const access = await this.supa.getStudentAccessState(userId);
    if (!access.hasFullAccess) {
      throw new ForbiddenException(
        'SUBSCRIPTION_REQUIRED: Subscribe to unlock full timed mock tests.',
      );
    }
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
          'id, question_text, question_type, difficulty, source_type, pyq_year, pyq_exam, pyq_paper, marks, negative_marks, hint',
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
          sourceType: q.source_type ?? null,
          pyqYear: q.pyq_year ?? null,
          pyqExam: q.pyq_exam ?? null,
          pyqPaper: q.pyq_paper ?? null,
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
            'id, question_text, question_type, difficulty, source_type, pyq_year, pyq_exam, pyq_paper, explanation, hint, marks, negative_marks',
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
        sourceType: q?.source_type ?? null,
        pyqYear: q?.pyq_year ?? null,
        pyqExam: q?.pyq_exam ?? null,
        pyqPaper: q?.pyq_paper ?? null,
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

  // ------------------------------------------------------------------
  // PUBLIC B2C DEMO TEST FUNNEL (NO LOGIN REQUIRED UNTIL REGISTER)
  // ------------------------------------------------------------------

  async getPublicDemoCatalog() {
    const [examsRes, gradesRes, curriculaRes, cgRes] = await Promise.all([
      this.db
        .from('exams')
        .select('id, name, code, description')
        .eq('is_active', true)
        .order('name'),
      this.db
        .from('grades')
        .select('id, name, code, sequence')
        .eq('is_active', true)
        .order('sequence'),
      this.db
        .from('curricula')
        .select('id, exam_id, name')
        .eq('is_active', true),
      this.db.from('curriculum_grades').select('curriculum_id, grade_id'),
    ]);

    if (examsRes.error || gradesRes.error) {
      throw new InternalServerErrorException('Unable to load demo catalog.');
    }

    return {
      exams: examsRes.data ?? [],
      grades: gradesRes.data ?? [],
      curricula: curriculaRes.data ?? [],
      curriculumGrades: cgRes.data ?? [],
    };
  }

  async startPublicDemoTest(body: {
    examCode: string;
    gradeId: string;
    limit?: number;
  }) {
    const examCode = body?.examCode?.trim().toUpperCase();
    const gradeId = body?.gradeId?.trim();
    const limit = Math.min(15, Math.max(1, Number(body?.limit ?? 15) || 15));

    if (!examCode || !gradeId) {
      throw new BadRequestException('Exam and grade are required.');
    }

    const [examRes, gradeRes] = await Promise.all([
      this.db
        .from('exams')
        .select('id, name, code, description')
        .eq('code', examCode)
        .eq('is_active', true)
        .maybeSingle(),
      this.db
        .from('grades')
        .select('id, name, code, sequence')
        .eq('id', gradeId)
        .eq('is_active', true)
        .maybeSingle(),
    ]);

    if (!examRes.data) {
      throw new NotFoundException('Selected exam is not active.');
    }
    if (!gradeRes.data) {
      throw new NotFoundException('Selected grade was not found.');
    }

    const { data: curricula } = await this.db
      .from('curricula')
      .select('id, name')
      .eq('exam_id', examRes.data.id)
      .eq('is_active', true);

    const curriculumIds = (curricula ?? []).map((c: any) => c.id);
    if (curriculumIds.length === 0) {
      return {
        exam: examRes.data,
        grade: gradeRes.data,
        questions: [],
      };
    }

    const loadTopicIdsForMapping = async (onlyGrade: boolean) => {
      let csQuery = this.db
        .from('curriculum_subjects')
        .select('id')
        .in('curriculum_id', curriculumIds);

      if (onlyGrade) {
        csQuery = csQuery.or(`grade_id.is.null,grade_id.eq.${gradeId}`);
      }

      const { data: mappings } = await csQuery;
      const mappingIds = (mappings ?? []).map((m: any) => m.id);
      if (!mappingIds.length) return [];

      const { data: chapters } = await this.db
        .from('chapters')
        .select('id')
        .in('curriculum_subject_id', mappingIds)
        .eq('is_active', true);

      const chapterIds = (chapters ?? []).map((c: any) => c.id);
      if (!chapterIds.length) return [];

      const { data: topics } = await this.db
        .from('topics')
        .select('id')
        .in('chapter_id', chapterIds)
        .eq('is_active', true);

      return (topics ?? []).map((t: any) => t.id);
    };

    const loadEligibleQuestions = async (topicIds: string[]) => {
      if (!topicIds.length) return [];
      const { data: qLinks } = await this.db
        .from('question_topics')
        .select('question_id')
        .in('topic_id', topicIds);

      const qIds = [
        ...new Set((qLinks ?? []).map((r: any) => r.question_id)),
      ];
      if (!qIds.length) return [];

      const { data: qs } = await this.db
        .from('questions')
        .select(
          'id, question_text, question_type, difficulty, source_type, pyq_year, pyq_exam, pyq_paper, marks, negative_marks, hint',
        )
        .in('id', qIds)
        .is('school_id', null)
        .eq('status', 'PUBLISHED')
        .eq('is_active', true);

      return qs ?? [];
    };

    let topicIds = await loadTopicIdsForMapping(true);
    let pool = await loadEligibleQuestions(topicIds);

    // Fallback to exam-wide Master Bank questions if this specific grade has none yet
    if (pool.length === 0) {
      topicIds = await loadTopicIdsForMapping(false);
      pool = await loadEligibleQuestions(topicIds);
    }

    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    const chosen = pool.slice(0, limit);
    if (!chosen.length) {
      return {
        exam: examRes.data,
        grade: gradeRes.data,
        questions: [],
      };
    }

    const { data: options } = await this.db
      .from('question_options')
      .select('id, question_id, option_text, option_order')
      .in(
        'question_id',
        chosen.map((q: any) => q.id),
      )
      .order('option_order');

    return {
      exam: examRes.data,
      grade: gradeRes.data,
      questions: chosen.map((q: any, idx: number) => ({
        questionOrder: idx + 1,
        questionId: q.id,
        questionText: q.question_text,
        questionType: q.question_type,
        difficulty: q.difficulty,
        sourceType: q.source_type ?? null,
        pyqYear: q.pyq_year ?? null,
        pyqExam: q.pyq_exam ?? null,
        pyqPaper: q.pyq_paper ?? null,
        marks: Number(q.marks ?? 4),
        negativeMarks: Number(q.negative_marks ?? 1),
        hint: q.hint,
        options: (options ?? [])
          .filter((o: any) => o.question_id === q.id)
          .map((o: any) => ({
            id: o.id,
            optionText: o.option_text,
            optionOrder: o.option_order,
          })),
      })),
    };
  }

  async evaluatePublicDemoTest(body: {
    answers: Array<{
      questionId: string;
      selectedOptionId?: string;
      answerText?: string;
    }>;
  }) {
    const submitted = Array.isArray(body?.answers) ? body.answers : [];
    const questionIds = [
      ...new Set(submitted.map((a) => a.questionId).filter(Boolean)),
    ];

    if (!questionIds.length || questionIds.length > 20) {
      throw new BadRequestException('Invalid demo submission.');
    }

    const [qRes, optRes, ansRes] = await Promise.all([
      this.db
        .from('questions')
        .select(
          'id, question_text, question_type, explanation, marks, negative_marks',
        )
        .in('id', questionIds)
        .is('school_id', null)
        .eq('is_active', true),
      this.db
        .from('question_options')
        .select('id, question_id, option_text, is_correct')
        .in('question_id', questionIds),
      this.db
        .from('question_answers')
        .select('question_id, answer_text')
        .in('question_id', questionIds),
    ]);

    const qMap = new Map((qRes.data ?? []).map((q: any) => [q.id, q]));
    const ansMap = new Map(
      (ansRes.data ?? []).map((a: any) => [a.question_id, a.answer_text]),
    );

    let attempted = 0;
    let correct = 0;
    let incorrect = 0;
    let skipped = 0;
    let totalScore = 0;
    let maxScore = 0;

    const review = submitted.map((sub) => {
      const q = qMap.get(sub.questionId);
      const marks = Number(q?.marks ?? 4);
      const neg = Number(q?.negative_marks ?? 1);
      maxScore += marks;

      const opts = (optRes.data ?? []).filter(
        (o: any) => o.question_id === sub.questionId,
      );
      const correctOpt = opts.find((o: any) => o.is_correct) ?? null;
      const correctText = ansMap.get(sub.questionId) ?? null;

      let isCorrect: boolean | null = null;
      let marksAwarded = 0;

      if (q?.question_type === 'NUMERICAL') {
        const given = sub.answerText?.trim();
        if (!given) {
          skipped += 1;
        } else {
          attempted += 1;
          isCorrect =
            Boolean(correctText) &&
            given.toLowerCase() === String(correctText).trim().toLowerCase();
          if (isCorrect) {
            correct += 1;
            marksAwarded = marks;
          } else {
            incorrect += 1;
            marksAwarded = -neg;
          }
        }
      } else {
        const pickedId = sub.selectedOptionId?.trim();
        if (!pickedId) {
          skipped += 1;
        } else {
          attempted += 1;
          const pickedOpt = opts.find((o: any) => o.id === pickedId);
          isCorrect = Boolean(pickedOpt?.is_correct);
          if (isCorrect) {
            correct += 1;
            marksAwarded = marks;
          } else {
            incorrect += 1;
            marksAwarded = -neg;
          }
        }
      }

      totalScore += marksAwarded;

      return {
        questionId: sub.questionId,
        questionText: q?.question_text ?? '',
        isCorrect,
        marksAwarded,
        correctOptionText: correctOpt?.option_text ?? null,
        correctAnswerText: correctText,
        explanation: q?.explanation ?? null,
      };
    });

    const percentage =
      maxScore > 0
        ? Math.max(0, Number(((totalScore / maxScore) * 100).toFixed(1)))
        : 0;

    return {
      summary: {
        totalQuestions: submitted.length,
        attempted,
        correct,
        incorrect,
        skipped,
        totalScore,
        maxScore,
        percentage,
      },
      review,
    };
  }

  async startAuthenticatedDemoTest(
    token: string,
    body: { examCode?: string; gradeId?: string; limit?: number },
  ) {
    const userId = await this.authorizeStudent(token);
    const access = await this.supa.getStudentAccessState(userId);

    if (!access.hasFullAccess && access.demoTestsRemaining <= 0) {
      throw new ForbiddenException(
        'DEMO_LIMIT_REACHED: You have completed all 3 demo tests. Subscribe to unlock full access.',
      );
    }

    const { data: profile } = await this.db
      .from('student_profiles')
      .select('preparation_path, grade_id')
      .eq('user_id', userId)
      .maybeSingle();

    const examCode = body?.examCode?.trim() || profile?.preparation_path || '';
    const gradeId = body?.gradeId?.trim() || profile?.grade_id || '';

    const demoPayload = await this.startPublicDemoTest({
      examCode,
      gradeId,
      limit: body?.limit ?? 15,
    });

    if (!access.hasFullAccess && demoPayload.questions.length > 0) {
      const nextUsed = access.demoTestsUsed + 1;
      await this.db
        .from('student_profiles')
        .update({ demo_tests_used: nextUsed })
        .eq('user_id', userId)
        .eq('demo_tests_used', access.demoTestsUsed);
    }

    const updatedAccess = await this.supa.getStudentAccessState(userId);
    return {
      ...demoPayload,
      access: updatedAccess,
    };
  }

  async evaluateAuthenticatedDemoTest(
    token: string,
    body: {
      answers: Array<{
        questionId: string;
        selectedOptionId?: string;
        answerText?: string;
      }>;
    },
  ) {
    await this.authorizeStudent(token);
    return this.evaluatePublicDemoTest(body);
  }

  async getSubscriptionPlans(token: string) {
    const userId = await this.authorizeStudent(token);
    const access = await this.supa.getStudentAccessState(userId);

    const [plansRes, couponsRes] = await Promise.all([
      this.db
        .from('individual_plans')
        .select('*')
        .eq('is_active', true)
        .order('sort_order'),
      this.db
        .from('student_coupons')
        .select('id, code, title, discount_percent, eligible_plans, expires_at')
        .eq('student_id', userId)
        .eq('status', 'AVAILABLE')
        .gt('expires_at', new Date().toISOString()),
    ]);

    return {
      access,
      plans: plansRes.data ?? [],
      coupons: couponsRes.data ?? [],
    };
  }

  async createSubscriptionCheckoutIntent(
    token: string,
    body: { planCode: string; couponCode?: string },
  ) {
    const userId = await this.authorizeStudent(token);
    const access = await this.supa.getStudentAccessState(userId);
    if (access.isSchoolStudent) {
      throw new ForbiddenException(
        'School accounts are managed under your school subscription.',
      );
    }

    const planCode = body?.planCode?.trim().toUpperCase();
    if (!planCode) {
      throw new BadRequestException('Please select a subscription plan.');
    }

    const { data: plan } = await this.db
      .from('individual_plans')
      .select('*')
      .eq('code', planCode)
      .eq('is_active', true)
      .maybeSingle();

    if (!plan) {
      throw new NotFoundException('Selected subscription plan was not found.');
    }

    let appliedCoupon: any = null;
    if (body?.couponCode?.trim()) {
      appliedCoupon = await this.rewards.validateCouponForStudent(token, {
        code: body.couponCode.trim(),
        planCode: plan.code,
      });
    }

    await this.db
      .from('student_profiles')
      .update({
        subscription_status: 'PENDING_PAYMENT',
        subscription_plan_code: plan.code,
      })
      .eq('user_id', userId);

    return {
      status: 'PENDING_PAYMENT',
      plan,
      appliedCoupon,
      message:
        'Plan selected. Payment gateway integration will complete activation once payment is confirmed.',
    };
  }
}
