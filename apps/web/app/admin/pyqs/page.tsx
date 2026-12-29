"use client";

import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import {
  BookMarked,
  CheckCircle2,
  AlertCircle,
  Download,
  FileText,
  Layers,
  Loader2,
  Send,
  Upload,
  Calendar,
  FolderTree,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import {
  downloadDocxTemplate,
  extractNormalizedQuestionFields,
  parseQuestionUploadFile,
} from "@/lib/document-parser";
import { writeWatermarkedWorkbook } from "@/lib/export-watermark";

type TopicIndexItem = {
  topic_id: string;
  topic_name: string;
  chapter_id?: string;
  chapter_name: string;
  subject_id?: string;
  subject_name: string;
  subject_code: string;
  grade_id?: string | null;
  grade_name: string;
  curriculum_id?: string;
  curriculum_name?: string;
  exam_id?: string;
  exam_name: string;
  exam_code: string;
};

type PyqSummary = {
  totalPyqs: number;
  papers: Array<{
    key: string;
    pyqYear: number | null;
    pyqExam: string;
    pyqPaper: string | null;
    total: number;
    published: number;
    draft: number;
    subjects: string[];
  }>;
  implicitBreakdown: Array<{
    examName: string;
    subjectName: string;
    totalQuestions: number;
    chapters: Array<{
      chapterName: string;
      totalQuestions: number;
      topics: Array<{ topicId: string; topicName: string; count: number }>;
    }>;
  }>;
};

type ParsedPyqPreview = {
  rowNumber: number;
  subjectLabel: string;
  chapterLabel: string;
  topicLabel: string;
  year: number | null;
  examLabel: string;
  paperLabel: string;
  errors: string[];
  payload: Record<string, any>;
};

function clean(v: unknown) {
  return String(v ?? "").trim();
}

function downloadPyqExcelTemplate() {
  const sample = [
    {
      exam: "JEE",
      pyq_year: 2024,
      pyq_exam: "JEE Main",
      pyq_paper: "Jan 27 Shift 1",
      subject: "Physics",
      chapter: "Laws of Motion",
      topic: "Newton's Second Law",
      question_text: "A particle of mass 2 kg moves under F = 10 N. Find acceleration in m/s².",
      question_type: "SINGLE_CHOICE",
      difficulty: "EASY",
      option_a: "2 m/s²",
      option_b: "5 m/s²",
      option_c: "10 m/s²",
      option_d: "20 m/s²",
      correct_options: "B",
      answer_text: "",
      explanation: "a = F/m = 10/2 = 5 m/s².",
      hint: "Use F = ma.",
      marks: 4,
      negative_marks: 1,
    },
    {
      exam: "JEE",
      pyq_year: 2024,
      pyq_exam: "JEE Main",
      pyq_paper: "Jan 27 Shift 1",
      subject: "Chemistry",
      chapter: "Atomic Structure",
      topic: "Quantum Numbers",
      question_text: "How many orbitals exist in the n = 3 shell?",
      question_type: "NUMERICAL",
      difficulty: "MEDIUM",
      option_a: "",
      option_b: "",
      option_c: "",
      option_d: "",
      correct_options: "",
      answer_text: "9",
      explanation: "Number of orbitals in shell n is n² = 3² = 9.",
      hint: "Recall n² rule.",
      marks: 4,
      negative_marks: 1,
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sample);
  ws["!cols"] = Array(21).fill({ wch: 20 });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "PYQ_Paper");
  writeWatermarkedWorkbook(wb, "Prayas_Prep_PYQ_Paper_Template.xlsx", {
    documentTitle: "Prayas Prep PYQ Paper Upload Template",
    isTemplate: true,
  });
}

function downloadPyqDocxTemplate() {
  downloadDocxTemplate(
    "Prayas_Prep_PYQ_Template.docx",
    "Prayas Prep - Previous Year Question Paper Upload Template",
    [
      "Each question maps automatically by Year/Paper AND implicitly enters Subject -> Chapter -> Topic divisions.",
      "Supported Question Types: SINGLE_CHOICE, MULTIPLE_CHOICE, NUMERICAL, TRUE_FALSE.",
    ],
    [
      "exam",
      "pyq_year",
      "pyq_exam",
      "pyq_paper",
      "subject",
      "chapter",
      "topic",
      "question_text",
      "question_type",
      "difficulty",
      "option_a",
      "option_b",
      "option_c",
      "option_d",
      "correct_options",
      "answer_text",
      "explanation",
      "marks",
      "negative_marks",
    ],
    [
      [
        "JEE",
        "2024",
        "JEE Main",
        "Jan Shift 1",
        "Physics",
        "Laws of Motion",
        "Newton's Second Law",
        "A 2 kg block accelerates at 3 m/s². Find net force (N).",
        "SINGLE_CHOICE",
        "EASY",
        "3 N",
        "5 N",
        "6 N",
        "9 N",
        "C",
        "",
        "F = m*a = 2*3 = 6 N.",
        "4",
        "1",
      ],
    ]
  );
}

export default function AdminPyqPapersPage() {
  const [topicIndex, setTopicIndex] = useState<TopicIndexItem[]>([]);
  const [summary, setSummary] = useState<PyqSummary | null>(null);
  const [loading, setLoading] = useState(true);

  // Paper defaults for uploaded file
  const [examCode, setExamCode] = useState("");
  const [pyqYear, setPyqYear] = useState("2024");
  const [pyqExamLabel, setPyqExamLabel] = useState("");
  const [pyqPaperLabel, setPyqPaperLabel] = useState("");
  const [defaultTopicId, setDefaultTopicId] = useState("");
  const [publishNow, setPublishNow] = useState(true);

  const [fileName, setFileName] = useState("");
  const [detectedPapers, setDetectedPapers] = useState<string[]>([]);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [publishingKey, setPublishingKey] = useState("");
  const [rows, setRows] = useState<ParsedPyqPreview[]>([]);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function loadData() {
    setLoading(true);
    setError("");
    try {
      const [idx, sum] = await Promise.all([
        apiFetch<TopicIndexItem[]>("/cms/syllabus/topic-index"),
        apiFetch<PyqSummary>("/cms/pyqs/summary"),
      ]);
      const list = Array.isArray(idx) ? idx : [];
      setTopicIndex(list);
      setSummary(sum);

      if (!examCode && list.length > 0) {
        setExamCode(list[0].exam_code);
        setPyqExamLabel(list[0].exam_name);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load PYQ catalog.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  const examOptions = useMemo(() => {
    const map = new Map<string, { code: string; name: string }>();
    for (const item of topicIndex) {
      if (!map.has(item.exam_code)) {
        map.set(item.exam_code, { code: item.exam_code, name: item.exam_name });
      }
    }
    return Array.from(map.values());
  }, [topicIndex]);

  const fallbackTopicOptions = useMemo(() => {
    return topicIndex.filter(
      (t) => !examCode || t.exam_code.toUpperCase() === examCode.toUpperCase()
    );
  }, [topicIndex, examCode]);

  function resolveTopicIdsForRow(row: Record<string, unknown>): {
    topicIds: string[];
    subjectLabel: string;
    chapterLabel: string;
    topicLabel: string;
    error?: string;
  } {
    const norm = (s: unknown) => String(s ?? "").trim().toLowerCase();
    const rowExam = norm(row.exam || row.exam_code || examCode);
    const rowSub = norm(row.subject || row.subject_name);
    const rowChap = norm(row.chapter || row.chapter_name);
    const rowTop = norm(row.topic || row.topic_name);

    if (!rowSub && !rowChap && !rowTop) {
      if (!defaultTopicId) {
        return {
          topicIds: [],
          subjectLabel: "—",
          chapterLabel: "—",
          topicLabel: "—",
          error: "Provide Subject/Chapter/Topic columns or pick a fallback topic above.",
        };
      }
      const fb = topicIndex.find((t) => t.topic_id === defaultTopicId);
      return {
        topicIds: [defaultTopicId],
        subjectLabel: fb?.subject_name ?? "Fallback",
        chapterLabel: fb?.chapter_name ?? "—",
        topicLabel: fb?.topic_name ?? "—",
      };
    }

    const matches = topicIndex.filter((item) => {
      if (rowExam) {
        const examOk =
          norm(item.exam_code) === rowExam || norm(item.exam_name) === rowExam;
        if (!examOk) return false;
      }
      if (rowSub) {
        const subOk =
          norm(item.subject_name) === rowSub || norm(item.subject_code) === rowSub;
        if (!subOk) return false;
      }
      if (rowChap && norm(item.chapter_name) !== rowChap) return false;
      if (rowTop && norm(item.topic_name) !== rowTop) return false;
      return true;
    });

    if (matches.length === 0) {
      if (defaultTopicId) {
        const fb = topicIndex.find((t) => t.topic_id === defaultTopicId);
        return {
          topicIds: [defaultTopicId],
          subjectLabel: fb?.subject_name ?? "Fallback",
          chapterLabel: fb?.chapter_name ?? "—",
          topicLabel: fb?.topic_name ?? "—",
        };
      }
      return {
        topicIds: [],
        subjectLabel: clean(row.subject || row.subject_name) || "?",
        chapterLabel: clean(row.chapter || row.chapter_name) || "?",
        topicLabel: clean(row.topic || row.topic_name) || "?",
        error: `Topic "${clean(row.topic || row.chapter || row.subject)}" not found in Syllabus.`,
      };
    }

    return {
      topicIds: [...new Set(matches.map((m) => m.topic_id))],
      subjectLabel: matches[0].subject_name,
      chapterLabel: matches[0].chapter_name,
      topicLabel: matches[0].topic_name,
    };
  }

  async function fileToBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result ?? "");
        const commaIdx = res.indexOf(",");
        resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
      };
      reader.onerror = () => reject(new Error(`Unable to read file ${file.name}`));
      reader.readAsDataURL(file);
    });
  }

  async function handleFilesSelect(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setError("");
    setMessage("");
    setDetectedPapers([]);
    setFileName(
      files.length === 1 ? files[0].name : `${files.length} files (${files[0].name}...)`
    );
    setRows([]);
    setParsing(true);

    try {
      const defaultExamObj = examOptions.find(
        (e) => e.code.toUpperCase() === examCode.toUpperCase()
      );

      const isMediaSet = files.every((f) => {
        const ext = f.name.split(".").pop()?.toLowerCase() || "";
        return (
          f.type.startsWith("image/") ||
          f.type === "application/pdf" ||
          ["pdf", "png", "jpg", "jpeg", "webp"].includes(ext)
        );
      });

      let parsed: Record<string, unknown>[] = [];
      let papersSummary: string[] = [];

      if (isMediaSet) {
        const encoded = await Promise.all(
          files.map(async (f) => {
            const ext = f.name.split(".").pop()?.toLowerCase() || "";
            const inferredMime =
              f.type ||
              (ext === "pdf"
                ? "application/pdf"
                : ext === "png"
                  ? "image/png"
                  : ext === "webp"
                    ? "image/webp"
                    : "image/jpeg");
            return {
              fileName: f.name,
              mimeType: inferredMime,
              base64Data: await fileToBase64(f),
            };
          })
        );

        const extracted = await apiFetch<{
          extractor: string;
          papersDetected?: string[];
          questions: Record<string, unknown>[];
        }>("/cms/pyqs/extract-media", {
          method: "POST",
          body: JSON.stringify({
            examCode: examCode || undefined,
            defaultYear: pyqYear ? Number(pyqYear) : undefined,
            defaultExamLabel:
              pyqExamLabel.trim() || defaultExamObj?.name || examCode || undefined,
            defaultPaperLabel: pyqPaperLabel.trim() || undefined,
            files: encoded,
          }),
        });

        parsed = Array.isArray(extracted?.questions) ? extracted.questions : [];
        papersSummary = Array.isArray(extracted?.papersDetected)
          ? extracted.papersDetected
          : [];
        setDetectedPapers(papersSummary);
      } else {
        const res = await parseQuestionUploadFile(files[0]);
        parsed = res.rows;
      }

      if (!parsed.length) {
        throw new Error("No questions found in the uploaded file(s).");
      }

      if (papersSummary.length > 0) {
        setMessage(
          `Extracted ${parsed.length} PYQ(s) across ${papersSummary.length} detected paper(s). Review below before uploading.`
        );
      }

      const seen = new Set<string>();

      const preview: ParsedPyqPreview[] = parsed.map((row: any, idx) => {
        const errs: string[] = [];
        const normalized = extractNormalizedQuestionFields(row);
        const qText = normalized.questionText;
        const type = normalized.questionType;
        const diff = normalized.difficulty;

        if (!qText) errs.push("Question text required.");
        else if (seen.has(qText.toLowerCase())) errs.push("Duplicate in file.");
        else seen.add(qText.toLowerCase());

        if (
          !["SINGLE_CHOICE", "MULTIPLE_CHOICE", "NUMERICAL", "TRUE_FALSE"].includes(
            type
          )
        ) {
          errs.push("Invalid question type.");
        }
        if (!["EASY", "MEDIUM", "HARD"].includes(diff)) {
          errs.push("Invalid level (must be EASY, MEDIUM, or HARD).");
        }

        const yrRaw = clean(row.pyq_year || row.year || pyqYear);
        const yrNum = yrRaw ? Number(yrRaw) : null;
        if (
          yrNum === null ||
          !Number.isInteger(yrNum) ||
          yrNum < 1970 ||
          yrNum > 2100
        ) {
          errs.push("Valid exam year (1970-2100) is required.");
        }

        const exLabel =
          clean(row.pyq_exam) || pyqExamLabel.trim() || defaultExamObj?.name || examCode;
        const paperLabel = clean(row.pyq_paper) || pyqPaperLabel.trim();

        const answerText = normalized.answerText;
        let options = normalized.options;
        if (normalized.answerParseError) errs.push(normalized.answerParseError);

        if (type === "SINGLE_CHOICE" || type === "MULTIPLE_CHOICE") {
          if (options.length < 2) errs.push("Need >= 2 options.");
          const correctCount = options.filter((o: any) => o.is_correct).length;
          if (correctCount === 0) errs.push("Missing Answer / correct option (e.g. A, 1, or option text).");
          if (type === "SINGLE_CHOICE" && correctCount !== 1) {
            errs.push("Single choice requires exactly 1 correct option.");
          }
        } else if (type === "TRUE_FALSE") {
          const tf = answerText.toUpperCase();
          if (tf !== "TRUE" && tf !== "FALSE") {
            errs.push('TRUE_FALSE requires Answer "True" or "False".');
          } else {
            options = [
              { option_text: "True", is_correct: tf === "TRUE" },
              { option_text: "False", is_correct: tf === "FALSE" },
            ];
          }
        } else if (!answerText) {
          errs.push("Answer required for NUMERICAL.");
        }

        const mapped = resolveTopicIdsForRow(row);
        if (mapped.error) errs.push(mapped.error);

        const marks = normalized.marks;
        const neg = normalized.negativeMarks;

        return {
          rowNumber: idx + 2,
          subjectLabel: mapped.subjectLabel,
          chapterLabel: mapped.chapterLabel,
          topicLabel: mapped.topicLabel,
          year: yrNum,
          examLabel: exLabel,
          paperLabel,
          errors: errs,
          payload: {
            question_text: qText,
            question_type: type,
            difficulty: diff,
            source_type: "PREVIOUS_YEAR",
            pyq_year: yrNum,
            pyq_exam: exLabel || null,
            pyq_paper: paperLabel || null,
            publish: publishNow,
            explanation: normalized.explanation,
            hint: clean(row.hint),
            marks: Number.isFinite(marks) ? marks : 4,
            negative_marks: Number.isFinite(neg) ? neg : 1,
            tags: clean(row.tags)
              .split(",")
              .map((t) => t.trim())
              .filter(Boolean),
            is_group_question: false,
            topic_ids: mapped.topicIds,
            ...(type === "NUMERICAL" ? { answer_text: answerText } : { options }),
          },
        };
      });

      setRows(preview);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to read PYQ file.");
    } finally {
      setParsing(false);
    }
  }

  const validRows = rows.filter((r) => r.errors.length === 0);
  const invalidCount = rows.length - validRows.length;

  async function importPyqPaper() {
    if (!validRows.length || invalidCount > 0) return;
    setImporting(true);
    setError("");
    setMessage("");
    try {
      const BATCH_SIZE = 200;
      let imported = 0;
      for (let i = 0; i < validRows.length; i += BATCH_SIZE) {
        const chunk = validRows.slice(i, i + BATCH_SIZE).map((r) => ({
          ...r.payload,
          publish: publishNow,
        }));
        const res = await apiFetch<{ imported_count: number }>(
          "/cms/questions/bulk-import",
          {
            method: "POST",
            body: JSON.stringify({ questions: chunk }),
          }
        );
        imported += Number(res?.imported_count ?? chunk.length);
      }
      setMessage(
        `Uploaded ${imported} Previous Year Questions${
          publishNow ? " and published live for students" : " as drafts"
        }. They are now indexed by both Year/Paper and Subject → Chapter → Topic.`
      );
      setRows([]);
      setFileName("");
      setDetectedPapers([]);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "PYQ paper upload failed.");
    } finally {
      setImporting(false);
    }
  }

  async function publishPaper(paper: PyqSummary["papers"][number]) {
    setPublishingKey(paper.key);
    setError("");
    setMessage("");
    try {
      const res = await apiFetch<{ publishedCount: number }>("/cms/pyqs/publish", {
        method: "POST",
        body: JSON.stringify({
          pyqYear: paper.pyqYear ?? undefined,
          pyqExam: paper.pyqExam,
          pyqPaper: paper.pyqPaper ?? "",
        }),
      });
      setMessage(
        `Published ${res.publishedCount} question(s) for ${paper.pyqExam} ${paper.pyqYear ?? ""}.`
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to publish paper.");
    } finally {
      setPublishingKey("");
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-blue-700">
            SUPER ADMIN ONLY / PYQ BANK
          </p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            Previous Year Question Papers (PYQs)
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Upload previous year exam papers once with Year &amp; Exam metadata.
            Questions are automatically organized both by Year/Paper and by
            Subject → Chapter → Topic for students.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={downloadPyqExcelTemplate}
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100"
          >
            <Download size={14} /> PYQ Excel Template
          </button>
          <button
            type="button"
            onClick={downloadPyqDocxTemplate}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
          >
            <FileText size={14} /> PYQ Word Template
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
          {message}
        </div>
      )}

      {/* Upload Section */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-blue-50 p-3 text-blue-700">
            <BookMarked size={22} />
          </div>
          <div>
            <h2 className="font-bold text-slate-900">
              Upload Previous Year Question Paper
            </h2>
            <p className="text-sm text-slate-500">
              Defaults below apply whenever a row in your file leaves Year, Exam, or Topic blank.
            </p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
          <label className="text-xs font-semibold uppercase text-slate-600">
            Target Exam
            <select
              value={examCode}
              onChange={(e) => {
                const next = e.target.value;
                setExamCode(next);
                const found = examOptions.find((x) => x.code === next);
                if (found) setPyqExamLabel(found.name);
                setDefaultTopicId("");
              }}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-900"
            >
              {examOptions.map((ex) => (
                <option key={ex.code} value={ex.code}>
                  {ex.name} ({ex.code})
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs font-semibold uppercase text-slate-600">
            Default Year *
            <input
              type="number"
              min={1970}
              max={2100}
              value={pyqYear}
              onChange={(e) => setPyqYear(e.target.value)}
              placeholder="2024"
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900"
            />
          </label>

          <label className="text-xs font-semibold uppercase text-slate-600">
            Corner Exam Label
            <input
              value={pyqExamLabel}
              onChange={(e) => setPyqExamLabel(e.target.value)}
              placeholder="e.g. JEE Main"
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900"
            />
          </label>

          <label className="text-xs font-semibold uppercase text-slate-600">
            Paper / Shift (Optional)
            <input
              value={pyqPaperLabel}
              onChange={(e) => setPyqPaperLabel(e.target.value)}
              placeholder="e.g. Jan 27 Shift 1"
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900"
            />
          </label>

          <label className="text-xs font-semibold uppercase text-slate-600">
            Fallback Topic (Optional)
            <select
              value={defaultTopicId}
              onChange={(e) => setDefaultTopicId(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900"
            >
              <option value="">Use sheet Topic columns</option>
              {fallbackTopicOptions.slice(0, 300).map((t) => (
                <option key={t.topic_id} value={t.topic_id}>
                  {t.subject_name} → {t.chapter_name} → {t.topic_name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-700">
          <input
            type="checkbox"
            checked={publishNow}
            onChange={(e) => setPublishNow(e.target.checked)}
            className="h-4 w-4 accent-blue-700"
          />
          Publish PYQs immediately so students can practice right away
        </label>

        <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center hover:border-blue-400 hover:bg-blue-50/40">
          {parsing ? (
            <Loader2 size={28} className="animate-spin text-blue-600" />
          ) : (
            <Upload size={28} className="text-blue-600" />
          )}
          <span className="mt-2 text-sm font-semibold text-slate-800">
            {parsing
              ? "Extracting questions from PDF / images..."
              : fileName ||
                "Choose PDF (single or multi-paper), Images (PNG/JPG/WEBP), Excel, CSV, Word (.docx), or JSON"}
          </span>
          <span className="mt-1 text-xs text-slate-500">
            Supports multi-paper PDF compilations and selecting multiple question-paper page images at once.
          </span>
          <input
            type="file"
            multiple
            accept=".xlsx,.xls,.csv,.docx,.doc,.txt,.json,.pdf,.png,.jpg,.jpeg,.webp"
            className="hidden"
            disabled={parsing}
            onChange={(e) => {
              void handleFilesSelect(e.target.files);
              e.currentTarget.value = "";
            }}
          />
        </label>

        {detectedPapers.length > 0 && (
          <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5">
            <p className="text-xs font-bold uppercase text-blue-800">
              Papers Detected Inside Upload ({detectedPapers.length})
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {detectedPapers.map((label, i) => (
                <span
                  key={i}
                  className="rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#073568]"
                >
                  {label}
                </span>
              ))}
            </div>
          </div>
        )}

        {rows.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                  <CheckCircle2 size={14} /> Valid: {validRows.length}
                </span>
                {invalidCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-xs font-bold text-red-700">
                    <AlertCircle size={14} /> Errors: {invalidCount}
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={importing || validRows.length === 0 || invalidCount > 0}
                onClick={() => void importPyqPaper()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#073568] px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-900 disabled:opacity-50"
              >
                {importing ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
                {importing
                  ? "Uploading PYQ Paper..."
                  : `Upload ${validRows.length} PYQs`}
              </button>
            </div>

            <div className="max-h-72 overflow-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Row</th>
                    <th className="px-3 py-2">Corner Tag</th>
                    <th className="px-3 py-2">Implicit Subject → Chapter → Topic</th>
                    <th className="px-3 py-2">Question</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.slice(0, 80).map((r) => (
                    <tr key={r.rowNumber}>
                      <td className="px-3 py-2 font-mono">{r.rowNumber}</td>
                      <td className="px-3 py-2">
                        <span className="rounded-md bg-blue-50 px-2 py-0.5 font-bold text-blue-800">
                          {r.examLabel} · {r.year ?? "?"}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-slate-700">
                        {r.subjectLabel} → {r.chapterLabel} → {r.topicLabel}
                      </td>
                      <td className="max-w-xs truncate px-3 py-2 text-slate-800">
                        {r.payload.question_text}
                      </td>
                      <td className="px-3 py-2">
                        {r.errors.length === 0 ? (
                          <span className="font-bold text-emerald-700">Ready</span>
                        ) : (
                          <span className="font-semibold text-red-600">
                            {r.errors.join(" ")}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Existing Papers & Implicit Subject Division */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar size={18} className="text-blue-700" />
              <h2 className="text-base font-bold text-slate-900">
                Uploaded Papers (By Year &amp; Exam)
              </h2>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
              {summary?.totalPyqs ?? 0} Total PYQs
            </span>
          </div>

          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">Loading papers...</p>
          ) : !summary?.papers.length ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
              No Previous Year Question papers uploaded yet.
            </div>
          ) : (
            <div className="space-y-3">
              {summary.papers.map((p) => (
                <div
                  key={p.key}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-[#073568] px-2.5 py-0.5 text-xs font-bold text-white">
                        {p.pyqYear ?? "Year Unset"}
                      </span>
                      <span className="text-sm font-bold text-slate-900">
                        {p.pyqExam}
                        {p.pyqPaper ? ` · ${p.pyqPaper}` : ""}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {p.total} Qs ({p.published} live · {p.draft} draft)
                      {p.subjects.length > 0 ? ` · ${p.subjects.join(", ")}` : ""}
                    </p>
                  </div>

                  {p.draft > 0 && (
                    <button
                      type="button"
                      disabled={publishingKey === p.key}
                      onClick={() => void publishPaper(p)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <Send size={13} />
                      {publishingKey === p.key
                        ? "Publishing..."
                        : `Publish ${p.draft} Drafts`}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <FolderTree size={18} className="text-indigo-700" />
            <h2 className="text-base font-bold text-slate-900">
              Implicit Division (Subject → Chapter → Topic)
            </h2>
          </div>

          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">Loading breakdown...</p>
          ) : !summary?.implicitBreakdown.length ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
              Uploaded papers automatically organize into subjects, chapters, and topics here.
            </div>
          ) : (
            <div className="max-h-[460px] space-y-3 overflow-y-auto pr-1">
              {summary.implicitBreakdown.map((s) => (
                <div
                  key={`${s.examName}-${s.subjectName}`}
                  className="rounded-xl border border-slate-200 p-4 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900">
                      {s.examName} · {s.subjectName}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
                      <Layers size={12} /> {s.totalQuestions} Qs
                    </span>
                  </div>
                  <div className="space-y-1.5 pl-2 border-l-2 border-slate-200">
                    {s.chapters.map((ch) => (
                      <div key={ch.chapterName} className="text-xs">
                        <p className="font-semibold text-slate-800">
                          {ch.chapterName}{" "}
                          <span className="text-slate-400">
                            ({ch.totalQuestions} Qs)
                          </span>
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {ch.topics.map((t) => (
                            <span
                              key={t.topicId}
                              className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700"
                            >
                              {t.topicName} ({t.count})
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
