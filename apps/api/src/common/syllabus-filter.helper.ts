import { SupabaseClient } from '@supabase/supabase-js';

export type SyllabusFilterInput = {
  examId?: string;
  curriculumId?: string;
  gradeId?: string;
  subjectId?: string;
  chapterId?: string;
  topicId?: string;
};

/**
 * Resolves the set of topic IDs matching the deepest provided syllabus filter.
 * Returns null when no syllabus filter is active.
 */
export async function resolveFilteredTopicIds(
  db: SupabaseClient,
  filters: SyllabusFilterInput,
): Promise<string[] | null> {
  if (filters.topicId) {
    return [filters.topicId];
  }

  if (filters.chapterId) {
    const { data } = await db
      .from('topics')
      .select('id')
      .eq('chapter_id', filters.chapterId);
    return (data ?? []).map((t: any) => t.id);
  }

  if (
    !filters.subjectId &&
    !filters.gradeId &&
    !filters.curriculumId &&
    !filters.examId
  ) {
    return null;
  }

  let curriculumIds: string[] | null = null;
  if (filters.curriculumId) {
    curriculumIds = [filters.curriculumId];
  } else if (filters.examId) {
    const { data: currs } = await db
      .from('curricula')
      .select('id')
      .eq('exam_id', filters.examId);
    curriculumIds = (currs ?? []).map((c: any) => c.id);
    if (!curriculumIds.length) return [];
  }

  let csQuery = db.from('curriculum_subjects').select('id');
  if (curriculumIds) {
    csQuery = csQuery.in('curriculum_id', curriculumIds);
  }
  if (filters.gradeId) {
    csQuery = csQuery.or(
      `grade_id.eq.${filters.gradeId},grade_id.is.null`,
    );
  }
  if (filters.subjectId) {
    csQuery = csQuery.eq('subject_id', filters.subjectId);
  }

  const { data: mappings } = await csQuery;
  const mappingIds = (mappings ?? []).map((m: any) => m.id);
  if (!mappingIds.length) return [];

  const { data: chapters } = await db
    .from('chapters')
    .select('id')
    .in('curriculum_subject_id', mappingIds);
  const chapterIds = (chapters ?? []).map((ch: any) => ch.id);
  if (!chapterIds.length) return [];

  const { data: topics } = await db
    .from('topics')
    .select('id')
    .in('chapter_id', chapterIds);
  return (topics ?? []).map((t: any) => t.id);
}
