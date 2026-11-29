
"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

type PracticeSessionProps = {
  questionIds: string[];
};

type PracticeQuestion = {
  attemptQuestionId: string;
  id: string;
  questionOrder: number;
  questionText: string;
  questionType: string;
  difficulty: string;
  marks: number | null;
  negativeMarks: number | null;
  hint: string | null;
  options: {
    id: string;
    optionText: string;
    optionOrder: number;
  }[];
};

type PracticeResult = {
  attempt_id: string;
  total_questions: number;
  attempted_questions: number;
  correct_answers: number;
  incorrect_answers: number;
  skipped_questions: number;
  total_score: number;
  percentage: number;
};

// Existing confirmed JEE Physics Practice test.
const PRACTICE_TEST_ID = "7d279b5f-ef0f-457c-9853-4468448d4bbe";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

export default function PracticeSession({
  questionIds,
}: PracticeSessionProps) {
  const [questions, setQuestions] = useState<PracticeQuestion[]>([]);
  const [attemptId, setAttemptId] = useState("");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState("");
  const [answerText, setAnswerText] = useState("");
  const [feedback, setFeedback] = useState<any>(null);
  const [result, setResult] = useState<PracticeResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function getToken() {
    const supabase = createClient();

    const { data, error } = await supabase.auth.getSession();

    if (error || !data.session?.access_token) {
      throw new Error(
        "Your login session has expired. Please log in again."
      );
    }

    return data.session.access_token;
  }

  async function startPractice() {
    setLoading(true);
    setError("");

    try {
      const token = await getToken();

      const response = await fetch(
        `${API_URL}/practice-attempts/start`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            testId: PRACTICE_TEST_ID,
            questionIds,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Unable to start practice."
        );
      }

      if (!data.attempt?.id || !Array.isArray(data.questions)) {
        throw new Error("Invalid response received from practice API.");
      }

      setAttemptId(data.attempt.id);

      setQuestions(
        data.questions.map((question: any) => ({
          ...question,
          id: question.questionId,
        }))
      );
    } catch (err: any) {
      setError(err.message || "Unable to start practice.");
    } finally {
      setLoading(false);
    }
  }

  async function saveAnswer() {
    if (!attemptId || !questions[currentIndex]) return;

    const question = questions[currentIndex];

    if (!selectedOption && !answerText.trim()) {
      setError("Please select or enter an answer.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const token = await getToken();

      const response = await fetch(
        `${API_URL}/practice-attempts/${attemptId}/answer`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            attemptQuestionId: question.attemptQuestionId,
            selectedOptionId: selectedOption || null,
            answerText: answerText.trim() || null,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Unable to save answer."
        );
      }

      setFeedback(data);
    } catch (err: any) {
      setError(err.message || "Unable to save answer.");
    } finally {
      setLoading(false);
    }
  }

  function nextQuestion() {
    setCurrentIndex((index) => index + 1);
    setSelectedOption("");
    setAnswerText("");
    setFeedback(null);
    setError("");
  }

  function previousQuestion() {
    setCurrentIndex((index) => index - 1);
    setSelectedOption("");
    setAnswerText("");
    setFeedback(null);
    setError("");
  }

  async function submitPractice() {
    setLoading(true);
    setError("");

    try {
      const token = await getToken();

      const response = await fetch(
        `${API_URL}/practice-attempts/${attemptId}/submit`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Unable to submit practice."
        );
      }

      // Backend returns the result directly.
      setResult(data);
    } catch (err: any) {
      setError(err.message || "Unable to submit practice.");
    } finally {
      setLoading(false);
    }
  }

  if (result) {
    return (
      <section className="rounded-2xl border bg-white p-8">
        <div className="text-center">
          <div className="text-4xl">🎉</div>

          <h2 className="mt-4 text-2xl font-black text-slate-900">
            Practice Completed!
          </h2>

          <p className="mt-2 text-slate-500">
            Your result has been saved successfully.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3">
          {[
            ["Total Questions", result.total_questions],
            ["Attempted", result.attempted_questions],
            ["Correct", result.correct_answers],
            ["Incorrect", result.incorrect_answers],
            ["Skipped", result.skipped_questions],
            ["Score", result.total_score],
          ].map(([label, value]) => (
            <div
              key={String(label)}
              className="rounded-xl bg-slate-50 p-4"
            >
              <p className="text-sm text-slate-500">{label}</p>

              <p className="mt-2 text-2xl font-black text-slate-900">
                {value}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-6 rounded-xl bg-blue-50 p-5 text-center">
          <p className="text-sm font-semibold text-blue-700">
            Percentage
          </p>

          <p className="mt-1 text-4xl font-black text-blue-900">
            {result.percentage ?? 0}%
          </p>
        </div>

        <a
          href="/dashboard/results"
          className="mt-7 block rounded-xl bg-blue-700 px-5 py-3 text-center font-bold text-white hover:bg-blue-800"
        >
          View All Results
        </a>
      </section>
    );
  }

  if (!attemptId) {
    return (
      <section className="rounded-2xl border bg-white p-8 text-center">
        <h3 className="text-xl font-black text-slate-900">
          Ready to Practice?
        </h3>

        <p className="mt-2 text-sm text-slate-500">
          {questionIds.length} questions are ready. Your progress will be
          saved as you answer.
        </p>

        {error && (
          <p className="mt-4 text-sm text-red-600">{error}</p>
        )}

        <button
          onClick={startPractice}
          disabled={loading || questionIds.length === 0}
          className="mt-6 rounded-xl bg-blue-700 px-8 py-3 font-bold text-white hover:bg-blue-800 disabled:opacity-50"
        >
          {loading ? "Starting..." : "Start Practice"}
        </button>
      </section>
    );
  }

  const question = questions[currentIndex];

  if (!question) {
    return (
      <p className="text-slate-500">
        Loading questions...
      </p>
    );
  }

  return (
    <section className="rounded-2xl border bg-white p-6 sm:p-8">
      <div className="flex items-center justify-between">
        <p className="text-sm font-bold text-blue-700">
          QUESTION {currentIndex + 1} OF {questions.length}
        </p>

        <span className="rounded-lg bg-slate-100 px-3 py-1 text-sm text-slate-600">
          {question.difficulty}
        </span>
      </div>

      <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full rounded-full bg-blue-700 transition-all"
          style={{
            width: `${
              ((currentIndex + 1) / questions.length) * 100
            }%`,
          }}
        />
      </div>

      <div className="mt-7">
        <p className="text-lg font-semibold leading-8 text-slate-900">
          {question.questionText}
        </p>

        <p className="mt-2 text-sm text-slate-500">
          Marks: {question.marks ?? 1} | Negative marks:{" "}
          {question.negativeMarks ?? 0}
        </p>
      </div>

      {question.options.length > 0 ? (
        <div className="mt-6 space-y-3">
          {question.options.map((option) => (
            <button
              key={option.id}
              disabled={!!feedback || loading}
              onClick={() => setSelectedOption(option.id)}
              className={`w-full rounded-xl border p-4 text-left transition ${
                selectedOption === option.id
                  ? "border-blue-600 bg-blue-50 text-blue-900"
                  : "border-slate-200 hover:border-blue-400"
              }`}
            >
              <span className="mr-3 font-bold">
                {String.fromCharCode(65 + option.optionOrder - 1)}.
              </span>

              {option.optionText}
            </button>
          ))}
        </div>
      ) : (
        <div className="mt-6">
          <label className="mb-2 block text-sm font-semibold text-slate-700">
            Your answer
          </label>

          <input
            value={answerText}
            disabled={!!feedback || loading}
            onChange={(event) => setAnswerText(event.target.value)}
            placeholder="Enter your answer"
            className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-600"
          />
        </div>
      )}

      {question.hint && (
        <details className="mt-5 rounded-xl bg-amber-50 p-4">
          <summary className="cursor-pointer font-semibold text-amber-800">
            Show Hint
          </summary>

          <p className="mt-2 text-sm text-amber-900">
            {question.hint}
          </p>
        </details>
      )}

      {feedback && (
        <div
          className={`mt-6 rounded-xl p-4 ${
            feedback.isCorrect
              ? "bg-green-50 text-green-800"
              : "bg-red-50 text-red-800"
          }`}
        >
          <p className="font-bold">
            {feedback.isCorrect
              ? "Correct answer!"
              : "Incorrect answer"}
          </p>

          <p className="mt-1 text-sm">
            Marks awarded: {feedback.marksAwarded}
          </p>

          {feedback.explanation && (
            <p className="mt-3 text-sm">
              {feedback.explanation}
            </p>
          )}
        </div>
      )}

      {error && (
        <p className="mt-4 text-sm text-red-600">{error}</p>
      )}

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={previousQuestion}
          disabled={currentIndex === 0 || loading}
          className="rounded-xl border px-5 py-3 font-semibold text-slate-700 disabled:opacity-40"
        >
          Previous
        </button>

        {!feedback ? (
          <button
            onClick={saveAnswer}
            disabled={loading}
            className="rounded-xl bg-blue-700 px-6 py-3 font-bold text-white disabled:opacity-50"
          >
            {loading ? "Saving..." : "Save Answer"}
          </button>
        ) : currentIndex < questions.length - 1 ? (
          <button
            onClick={nextQuestion}
            className="rounded-xl bg-blue-700 px-6 py-3 font-bold text-white"
          >
            Next Question
          </button>
        ) : (
          <button
            onClick={submitPractice}
            disabled={loading}
            className="rounded-xl bg-green-700 px-6 py-3 font-bold text-white disabled:opacity-50"
          >
            {loading ? "Submitting..." : "Submit Practice"}
          </button>
        )}
      </div>
    </section>
  );
}
