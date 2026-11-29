import { supabase } from "./supabase";
import { apiFetch } from "./api";

const PRACTICE_TEST_ID =
  "7d279b5f-ef0f-457c-9853-4468448d4bbe";

export type PracticeHistoryItem = {
  attemptId: string;
  testId: string;
  testName: string;
  status: string;
  startedAt: string;
  submittedAt: string | null;
  score: number;
  totalQuestions: number;
  attemptedQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  skippedQuestions: number;
  totalScore: number;
  percentage: number;
  durationSeconds: number;
  createdAt: string;
};

export type HistoricalReviewOption = {
  id: string;
  optionText: string;
  optionOrder: number;
  isCorrect: boolean;
};

export type HistoricalReviewItem = {
  attemptQuestionId: string;
  questionId: string;
  questionOrder: number;
  questionText: string;
  explanation: string | null;
  hint: string | null;
  marks: number;
  negativeMarks: number;
  options: HistoricalReviewOption[];
  selectedOptionId: string | null;
  selectedOptionText: string | null;
  correctOptionId: string | null;
  correctOptionText: string | null;
  isCorrect: boolean | null;
  marksAwarded: number;
  timeTakenSeconds: number;
};

export async function createPracticeAttempt() {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new Error("User is not authenticated.");
  }

  const { data, error } = await supabase
    .from("attempts")
    .insert({
      test_id: PRACTICE_TEST_ID,
      student_id: user.id,
      status: "IN_PROGRESS",
      started_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (error) {
    console.error("Error creating practice attempt:", error);
    throw error;
  }

  return data.id;
}

export async function createAttemptQuestions(
  attemptId: string,
  questionIds: string[]
) {
  const rows = questionIds.map((questionId, index) => ({
    attempt_id: attemptId,
    question_id: questionId,
    question_order: index + 1,
  }));

  const { data, error } = await supabase
    .from("attempt_questions")
    .insert(rows)
    .select("id, question_id, question_order");

  if (error) {
    console.error("Error creating attempt questions:", error);
    throw error;
  }

  return data;
}

export async function saveStudentAnswer({
  attemptQuestionId,
  selectedOptionId,
  isCorrect,
  marksAwarded,
  timeTakenSeconds,
}: {
  attemptQuestionId: string;
  selectedOptionId: string;
  isCorrect: boolean;
  marksAwarded: number;
  timeTakenSeconds: number;
}) {
  const { data, error } = await supabase
    .from("student_answers")
    .insert({
      attempt_question_id: attemptQuestionId,
      selected_option_id: selectedOptionId,
      is_correct: isCorrect,
      marks_awarded: marksAwarded,
      time_taken_seconds: timeTakenSeconds,
      answered_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (error) {
    console.error("Error saving student answer:", error);
    throw error;
  }

  return data.id;
}

export async function submitPracticeAttempt(
  attemptId: string,
  score: number
) {
  const { error } = await supabase
    .from("attempts")
    .update({
      status: "SUBMITTED",
      submitted_at: new Date().toISOString(),
      score,
    })
    .eq("id", attemptId);

  if (error) {
    console.error("Error submitting practice attempt:", error);
    throw error;
  }
}

export async function savePracticeResult({
  attemptId,
  totalQuestions,
  attemptedQuestions,
  correctAnswers,
  incorrectAnswers,
  skippedQuestions,
  totalScore,
  percentage,
}: {
  attemptId: string;
  totalQuestions: number;
  attemptedQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  skippedQuestions: number;
  totalScore: number;
  percentage: number;
}) {
  const { data, error } = await supabase
    .from("results")
    .insert({
      attempt_id: attemptId,
      total_questions: totalQuestions,
      attempted_questions: attemptedQuestions,
      correct_answers: correctAnswers,
      incorrect_answers: incorrectAnswers,
      skipped_questions: skippedQuestions,
      total_score: totalScore,
      percentage,
    })
    .select("id")
    .single();

  if (error) {
    console.error("Error saving practice result:", error);
    throw error;
  }

  return data.id;
}

/**
 * Returns the authenticated student's completed practice attempts.
 *
 * The current database model links an attempt to a test, and the test
 * links to a curriculum. A curriculum can contain multiple subjects,
 * so this function intentionally uses the test name as the activity
 * label instead of incorrectly assigning a single subject from the
 * curriculum.
 */
export async function getPracticeHistory(): Promise<
  PracticeHistoryItem[]
> {
  const data = await apiFetch<any[]>("/practice-attempts/history");

  return (data ?? [])
    .filter((attempt) => attempt.status === "SUBMITTED")
    .map((attempt: any) => {
      const test = Array.isArray(attempt.tests)
        ? attempt.tests[0]
        : attempt.tests;
      const topic = Array.isArray(attempt.topics)
        ? attempt.topics[0]
        : attempt.topics;
      const result = Array.isArray(attempt.results)
        ? attempt.results[0]
        : attempt.results;

      const startedAt = new Date(attempt.started_at);
      const submittedAt = attempt.submitted_at
        ? new Date(attempt.submitted_at)
        : null;

      const durationSeconds =
        submittedAt && !Number.isNaN(startedAt.getTime())
          ? Math.max(
              0,
              Math.floor(
                (submittedAt.getTime() - startedAt.getTime()) / 1000
              )
            )
          : 0;

      return {
        attemptId: attempt.id,
        testId: attempt.test_id ?? attempt.topic_id ?? "",
        testName: test?.name ?? topic?.name ?? "Practice Session",
        status: attempt.status,
        startedAt: attempt.started_at,
        submittedAt: attempt.submitted_at ?? null,
        score: Number(attempt.score ?? result?.total_score ?? 0),
        totalQuestions: Number(result?.total_questions ?? 0),
        attemptedQuestions: Number(result?.attempted_questions ?? 0),
        correctAnswers: Number(result?.correct_answers ?? 0),
        incorrectAnswers: Number(result?.incorrect_answers ?? 0),
        skippedQuestions: Number(result?.skipped_questions ?? 0),
        totalScore: Number(result?.total_score ?? attempt.score ?? 0),
        percentage: Number(result?.percentage ?? 0),
        durationSeconds,
        createdAt: attempt.submitted_at ?? attempt.started_at,
      };
    });
}

export async function getHistoricalPracticeReview(
  attemptId: string
): Promise<HistoricalReviewItem[]> {
  const res = await apiFetch<{ items: HistoricalReviewItem[] }>(
    `/student/attempts/${encodeURIComponent(attemptId)}/review`
  );

  return res.items ?? [];
}
