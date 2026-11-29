
"use client";

import { useState } from "react";
import { CheckCircle2, XCircle, Lightbulb, Eye } from "lucide-react";

type Option = {
  id: string;
  option_text: string;
  option_order: number;
  is_correct: boolean;
};

type PracticeQuestion = {
  id: string;
  question_text: string;
  question_type: string;
  difficulty: string;
  marks: number | null;
  negative_marks: number | null;
  hint: string | null;
  explanation: string | null;
  options: Option[];
  answers: string[];
};

type Props = {
  question: PracticeQuestion;
  index: number;
};

export default function PracticeQuestionCard({ question, index }: Props) {
  const [selectedOption, setSelectedOption] = useState("");
  const [typedAnswer, setTypedAnswer] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [showHint, setShowHint] = useState(false);

  const hasOptions = question.options.length > 0;
  const hasAnswerKey = hasOptions
    ? question.options.some((option) => option.is_correct)
    : question.answers.length > 0;

  const normalizedAnswer = typedAnswer.trim().toLowerCase();

  const isCorrect = hasOptions
    ? question.options.some(
        (option) => option.id === selectedOption && option.is_correct
      )
    : question.answers.some(
        (answer) => answer.trim().toLowerCase() === normalizedAnswer
      );

  const canSubmit = hasOptions
    ? selectedOption !== ""
    : typedAnswer.trim() !== "";

  function submitAnswer() {
    if (!canSubmit || submitted) return;
    setSubmitted(true);
  }

  function resetAnswer() {
    setSelectedOption("");
    setTypedAnswer("");
    setSubmitted(false);
    setShowHint(false);
  }

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm font-bold text-blue-700">
          QUESTION {index + 1}
        </span>

        <div className="flex gap-2">
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
            {question.question_type}
          </span>

          <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            {question.difficulty}
          </span>
        </div>
      </div>

      <p className="mt-5 whitespace-pre-wrap text-base font-medium leading-7 text-slate-800">
        {question.question_text}
      </p>

      {hasOptions ? (
        <div className="mt-6 space-y-3">
          {question.options.map((option, optionIndex) => {
            const selected = selectedOption === option.id;

            let optionStyle =
              "border-slate-200 hover:border-blue-400 hover:bg-blue-50";

            if (selected) {
              optionStyle = "border-blue-600 bg-blue-50";
            }

            if (submitted && option.is_correct) {
              optionStyle = "border-green-500 bg-green-50";
            } else if (submitted && selected && !option.is_correct) {
              optionStyle = "border-red-400 bg-red-50";
            }

            return (
              <label
                key={option.id}
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${optionStyle} ${
                  submitted ? "cursor-default" : ""
                }`}
              >
                <input
                  type="radio"
                  name={`question-${question.id}`}
                  value={option.id}
                  checked={selected}
                  disabled={submitted}
                  onChange={() => setSelectedOption(option.id)}
                  className="mt-1 accent-blue-700"
                />

                <span className="font-semibold text-slate-700">
                  {String.fromCharCode(65 + optionIndex)}.
                </span>

                <span className="text-sm leading-6 text-slate-700">
                  {option.option_text}
                </span>

                {submitted && option.is_correct && (
                  <CheckCircle2 className="ml-auto shrink-0 text-green-600" size={19} />
                )}

                {submitted && selected && !option.is_correct && (
                  <XCircle className="ml-auto shrink-0 text-red-600" size={19} />
                )}
              </label>
            );
          })}
        </div>
      ) : (
        <div className="mt-6">
          <label className="mb-2 block text-sm font-semibold text-slate-700">
            Your answer
          </label>

          <input
            type="text"
            value={typedAnswer}
            disabled={submitted}
            onChange={(event) => setTypedAnswer(event.target.value)}
            placeholder="Enter your answer"
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-blue-600"
          />
        </div>
      )}

      {question.hint && (
        <div className="mt-5">
          <button
            type="button"
            onClick={() => setShowHint(!showHint)}
            className="inline-flex items-center gap-2 text-sm font-semibold text-amber-700 hover:text-amber-800"
          >
            <Lightbulb size={17} />
            {showHint ? "Hide hint" : "Show hint"}
          </button>

          {showHint && (
            <div className="mt-3 rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-900">
              {question.hint}
            </div>
          )}
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
        <span className="text-sm text-slate-500">
          {question.marks ?? 0} marks
          {question.negative_marks
            ? ` · ${question.negative_marks} negative marks`
            : ""}
        </span>

        {!submitted ? (
          <button
            type="button"
            disabled={!canSubmit}
            onClick={submitAnswer}
            className="rounded-xl bg-blue-700 px-6 py-3 text-sm font-bold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Submit Answer
          </button>
        ) : (
          <button
            type="button"
            onClick={resetAnswer}
            className="rounded-xl border border-blue-200 px-5 py-3 text-sm font-bold text-blue-700 hover:bg-blue-50"
          >
            Try Again
          </button>
        )}
      </div>

      {submitted && (
        <div
          className={`mt-5 rounded-xl p-4 ${
            !hasAnswerKey
              ? "bg-amber-50 text-amber-900"
              : isCorrect
                ? "bg-green-50 text-green-800"
                : "bg-red-50 text-red-800"
          }`}
        >
          <div className="flex items-center gap-2 font-bold">
            {!hasAnswerKey ? (
              <>
                <Eye size={19} />
                Answer key unavailable
              </>
            ) : isCorrect ? (
              <>
                <CheckCircle2 size={19} />
                Correct answer!
              </>
            ) : (
              <>
                <XCircle size={19} />
                Incorrect answer
              </>
            )}
          </div>

          {hasAnswerKey && (
            <p className="mt-2 text-sm">
              {isCorrect
                ? `You earned ${question.marks ?? 0} marks.`
                : `Marks: ${question.negative_marks ? `-${question.negative_marks}` : "0"}`}
            </p>
          )}

          {!hasAnswerKey && (
            <p className="mt-2 text-sm">
              This question does not have a configured answer key yet.
            </p>
          )}

          {!hasOptions && question.answers.length > 0 && !isCorrect && (
            <p className="mt-2 text-sm">
              Correct answer: <strong>{question.answers.join(", ")}</strong>
            </p>
          )}

          {question.explanation && (
            <div className="mt-4 border-t border-current/10 pt-3">
              <p className="text-sm font-bold">Explanation</p>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-6">
                {question.explanation}
              </p>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
