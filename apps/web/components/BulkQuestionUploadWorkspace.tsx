"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import {
  ArrowLeft,
  Download,
  Upload,
  FileSpreadsheet,
  FileText,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Trash2,
  Plus,
  X,
  Layers,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import {
  downloadDocxTemplate,
  extractNormalizedQuestionFields,
  parseQuestionUploadFile,
} from "@/lib/document-parser";
import { writeWatermarkedWorkbook } from "@/lib/export-watermark";

type Item = {
  id: string;
  name: string;
  code?: string;
};

export type TopicIndexItem = {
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

type QuestionInput = {
  question_text: string;
  question_type:
    | "SINGLE_CHOICE"
    | "MULTIPLE_CHOICE"
    | "NUMERICAL"
    | "TRUE_FALSE";
  difficulty: "EASY" | "MEDIUM" | "HARD";
  source_type:
    | "VERIFIED"
    | "IMPORTED"
    | "PREVIOUS_YEAR"
    | "TEACHER_CREATED";
  pyq_year?: number | null;
  pyq_exam?: string | null;
  pyq_paper?: string | null;
  explanation?: string;
  hint?: string;
  marks: number;
  negative_marks: number;
  tags: string[];
  is_group_question: boolean;
  topic_ids: string[];
  options?: { option_text: string; is_correct: boolean }[];
  answer_text?: string;
  publish?: boolean;
};

type PreviewRow = {
  rowNumber: number;
  mappedLabels: string[];
  question: QuestionInput;
  errors: string[];
};

const templateHeaders = [
  "Grade",
  "Subject",
  "Chapter",
  "Topic",
  "Exam",
  "level",
  "marks",
  "penality",
  "Question type",
  "Question",
  "option1",
  "option2",
  "option3",
  "option4",
  "Answer",
  "Explanation",
];

function clean(value: unknown) {
  return String(value ?? "").trim();
}

function downloadExcelTemplate() {
  const example = [
    {
      Grade: "Class 11, Class 12",
      Subject: "Physics",
      Chapter: "Laws of Motion",
      Topic: "Newton's Second Law",
      Exam: "JEE",
      level: "EASY",
      marks: 4,
      penality: 1,
      "Question type": "SINGLE_CHOICE",
      Question: "What is the SI unit of force?",
      option1: "Newton",
      option2: "Joule",
      option3: "Watt",
      option4: "Pascal",
      Answer: "A",
      Explanation: "Force is measured in Newtons (kg·m/s²).",
    },
    {
      Grade: "Class 11, Class 12",
      Subject: "Physics",
      Chapter: "Units and Measurements",
      Topic: "Significant Figures",
      Exam: "JEE",
      level: "MEDIUM",
      marks: 4,
      penality: 1,
      "Question type": "NUMERICAL",
      Question: "What is the approximate value of pi (2 decimals)?",
      option1: "",
      option2: "",
      option3: "",
      option4: "",
      Answer: "3.14",
      Explanation: "Pi is approximately 3.14.",
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(example, {
    header: templateHeaders,
  });
  worksheet["!cols"] = templateHeaders.map((h) => ({
    wch: h === "Question" || h === "Explanation" ? 36 : 20,
  }));

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Questions");
  writeWatermarkedWorkbook(workbook, "Prayas_Prep_Question_Template.xlsx", {
    documentTitle: "Prayas Prep Question Bank Upload Template",
    isTemplate: true,
  });
}

function downloadWordTemplate() {
  downloadDocxTemplate(
    "Prayas_Prep_Question_Template.docx",
    "Prayas Prep - Bulk Question Upload Template",
    [
      "Instructions: Fill in the 16 columns below (Grade, Subject, Chapter, Topic, Exam, level, marks, penality, Question type, Question, option1..option4, Answer, Explanation). Multiple grades can be comma-separated (e.g. Class 11, Class 12).",
      "Supported Question type: SINGLE_CHOICE, MULTIPLE_CHOICE, NUMERICAL, TRUE_FALSE. Supported level: EASY, MEDIUM, HARD. For Answer on choice questions, enter A/B/C/D, 1/2/3/4, or exact matching option text.",
    ],
    templateHeaders,
    [
      [
        "Class 11, Class 12",
        "Physics",
        "Laws of Motion",
        "Newton's Second Law",
        "JEE",
        "EASY",
        "4",
        "1",
        "SINGLE_CHOICE",
        "What is the SI unit of force?",
        "Newton",
        "Joule",
        "Watt",
        "Pascal",
        "A",
        "Force is measured in Newtons.",
      ],
      [
        "Class 11, Class 12",
        "Physics",
        "Units and Measurements",
        "Significant Figures",
        "JEE",
        "MEDIUM",
        "4",
        "1",
        "NUMERICAL",
        "What is the approximate value of pi to 2 decimal places?",
        "",
        "",
        "",
        "",
        "3.14",
        "Pi is approximately 3.14.",
      ],
    ]
  );
}

function downloadJsonTemplate() {
  const sample = [
    {
      Grade: "Class 11, Class 12",
      Subject: "Physics",
      Chapter: "Laws of Motion",
      Topic: "Newton's Second Law",
      Exam: "JEE",
      level: "EASY",
      marks: 4,
      penality: 1,
      "Question type": "SINGLE_CHOICE",
      Question: "What is the SI unit of force?",
      option1: "Newton",
      option2: "Joule",
      option3: "Watt",
      option4: "Pascal",
      Answer: "A",
      Explanation: "Force is measured in Newtons.",
    },
  ];
  const blob = new Blob([JSON.stringify(sample, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "Prayas_Prep_Question_Template.json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function resolveRowTopics(
  row: Record<string, unknown>,
  fallbackTopicIds: string[],
  topicIndex: TopicIndexItem[],
  forceFallback = false
): { topicIds: string[]; labels: string[]; error?: string } {
  const rowTopicRaw = clean(row.topic || row.topics);
  const rowChapter = clean(row.chapter);
  const rowSubject = clean(row.subject);
  const rowGradeRaw = clean(row.grades || row.grade);
  const rowExamRaw = clean(row.exam);

  // If forced to use fallback OR row does not provide per-row syllabus columns
  if (
    forceFallback ||
    (!rowTopicRaw &&
      !rowChapter &&
      !rowSubject &&
      !rowGradeRaw &&
      !rowExamRaw)
  ) {
    if (!fallbackTopicIds.length) {
      return {
        topicIds: [],
        labels: ["Unmapped"],
        error:
          "Add at least one default multi-grade topic above, or provide exam/grades/subject/chapter/topic columns in the file.",
      };
    }
    const labels = fallbackTopicIds.map((id) => {
      const found = topicIndex.find((t) => t.topic_id === id);
      return found
        ? `${found.exam_code} (${found.grade_name}) → ${found.subject_name} → ${found.topic_name}`
        : id;
    });
    return { topicIds: [...new Set(fallbackTopicIds)], labels };
  }

  if (!rowTopicRaw) {
    return {
      topicIds: [],
      labels: ["Unmapped"],
      error: "Topic name is required when using row-level syllabus mapping.",
    };
  }

  const gradeList = rowGradeRaw
    ? rowGradeRaw
        .split(/[,;|]/)
        .map((g) => g.trim())
        .filter(Boolean)
    : [""];

  const examList = rowExamRaw
    ? rowExamRaw
        .split(/[,;|]/)
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean)
    : [];

  const topicList = rowTopicRaw
    .split(/[;|]/)
    .map((t) => t.trim())
    .filter(Boolean);

  const normExam = (e: string) =>
    e.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ");

  const normGrade = (g: string) =>
    g.trim().toLowerCase().replace(/^(?:class|grade|std)\s+/i, "");

  const matchedIds: string[] = [];
  const matchedLabels: string[] = [];

  for (const gradeNeedle of gradeList) {
    for (const topicNeedle of topicList) {
      const matches = topicIndex.filter((item) => {
        const topicOk =
          item.topic_name.toLowerCase() === topicNeedle.toLowerCase();
        const chapterOk =
          !rowChapter ||
          item.chapter_name.toLowerCase() === rowChapter.toLowerCase();
        const subjectOk =
          !rowSubject ||
          item.subject_name.toLowerCase() === rowSubject.toLowerCase() ||
          item.subject_code.toLowerCase() === rowSubject.toLowerCase();
        const gradeOk =
          !gradeNeedle ||
          normGrade(item.grade_name) === normGrade(gradeNeedle);
        const examOk =
          examList.length === 0 ||
          examList.some((ex) => {
            const nEx = normExam(ex);
            const nName = normExam(item.exam_name);
            const nCode = normExam(item.exam_code);
            return (
              nName === nEx ||
              nCode === nEx ||
              nName.includes(nEx) ||
              nEx.includes(nCode)
            );
          });
        return topicOk && chapterOk && subjectOk && gradeOk && examOk;
      });

      if (matches.length === 0) {
        if (fallbackTopicIds.length > 0) {
          // Graceful fallback notice if row metadata couldn't find exact DB match
          return {
            topicIds: [],
            labels: [
              `${rowExamRaw || "*"} (${gradeNeedle || "*"}) → ${rowSubject || "*"} → ${topicNeedle}`,
            ],
            error: `No matching active syllabus topic found for "${topicNeedle}"${
              gradeNeedle ? ` in "${gradeNeedle}"` : ""
            }. Tip: Enable "Apply selected default targets to ALL rows" above to map all questions directly to your selected topic(s).`,
          };
        }
        return {
          topicIds: [],
          labels: [
            `${rowExamRaw || "*"} (${gradeNeedle || "*"}) → ${rowSubject || "*"} → ${topicNeedle}`,
          ],
          error: `No matching active topic found for "${topicNeedle}"${
            gradeNeedle ? ` in "${gradeNeedle}"` : ""
          }.`,
        };
      }

      if (matches.length > 1 && !gradeNeedle) {
        for (const m of matches) {
          if (!matchedIds.includes(m.topic_id)) {
            matchedIds.push(m.topic_id);
            matchedLabels.push(
              `${m.exam_code} (${m.grade_name}) → ${m.subject_name} → ${m.topic_name}`
            );
          }
        }
      } else {
        for (const m of matches) {
          if (!matchedIds.includes(m.topic_id)) {
            matchedIds.push(m.topic_id);
            matchedLabels.push(
              `${m.exam_code} (${m.grade_name}) → ${m.subject_name} → ${m.topic_name}`
            );
          }
        }
      }
    }
  }

  return { topicIds: matchedIds, labels: matchedLabels };
}

function validateRows(
  rawRows: Record<string, unknown>[],
  fallbackTopicIds: string[],
  topicIndex: TopicIndexItem[],
  publishImmediately: boolean,
  defaultSourceType: QuestionInput["source_type"],
  forceFallback: boolean
): PreviewRow[] {
  const seenTexts = new Set<string>();

  return rawRows.map((row, index) => {
    const errors: string[] = [];

    const normalized = extractNormalizedQuestionFields(row);
    const questionText = normalized.questionText;
    const type = normalized.questionType;
    const difficulty = normalized.difficulty;
    const source =
      clean(row.source_type || row.source).toUpperCase() || defaultSourceType;

    if (!questionText) {
      errors.push("Question text is required.");
    } else {
      const normalizedText = questionText.toLowerCase();
      if (seenTexts.has(normalizedText)) {
        errors.push("Duplicate question text in this file.");
      }
      seenTexts.add(normalizedText);
    }

    if (
      !["SINGLE_CHOICE", "MULTIPLE_CHOICE", "NUMERICAL", "TRUE_FALSE"].includes(
        type
      )
    ) {
      errors.push("Invalid question type.");
    }
    if (!["EASY", "MEDIUM", "HARD"].includes(difficulty)) {
      errors.push("Invalid level (must be EASY, MEDIUM, or HARD).");
    }
    if (
      !["VERIFIED", "IMPORTED", "PREVIOUS_YEAR", "TEACHER_CREATED"].includes(
        source
      )
    ) {
      errors.push("Invalid source type.");
    }

    const marks = normalized.marks;
    const negativeMarks = normalized.negativeMarks;

    if (!Number.isFinite(marks) || marks < 0)
      errors.push("Marks must be a non-negative number.");
    if (!Number.isFinite(negativeMarks) || negativeMarks < 0)
      errors.push("Penality / negative marks must be a non-negative number.");

    const answerText = normalized.answerText;
    let options = normalized.options;

    if (normalized.answerParseError) {
      errors.push(normalized.answerParseError);
    }

    if (type === "SINGLE_CHOICE" || type === "MULTIPLE_CHOICE") {
      if (options.length < 2) errors.push("At least two options are required.");
      if (options.filter((option) => option.is_correct).length === 0)
        errors.push("Enter correct Answer (e.g. A, 1, or option text).");
      if (
        type === "SINGLE_CHOICE" &&
        options.filter((option) => option.is_correct).length !== 1
      ) {
        errors.push("Single-choice questions need exactly one correct option.");
      }
    } else if (type === "TRUE_FALSE") {
      const tf = answerText.toUpperCase();
      if (tf !== "TRUE" && tf !== "FALSE") {
        errors.push('TRUE_FALSE questions require Answer "True" or "False".');
      } else {
        options = [
          { option_text: "True", is_correct: tf === "TRUE" },
          { option_text: "False", is_correct: tf === "FALSE" },
        ];
      }
    } else if (!answerText) {
      errors.push("Answer is required for numerical questions.");
    }

    const mapped = resolveRowTopics(
      row,
      fallbackTopicIds,
      topicIndex,
      forceFallback
    );
    if (mapped.error) errors.push(mapped.error);

    const tags = Array.isArray(row.tags)
      ? row.tags.map((t) => clean(t)).filter(Boolean)
      : clean(row.tags)
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean);

    const isGroup = ["true", "yes", "1"].includes(
      clean(row.is_group_question).toLowerCase()
    );

    const pyqYearRaw = clean(row.pyq_year || row.year);
    const pyqYearNum = pyqYearRaw ? Number(pyqYearRaw) : null;
    if (
      pyqYearNum !== null &&
      (!Number.isInteger(pyqYearNum) || pyqYearNum < 1970 || pyqYearNum > 2100)
    ) {
      errors.push("PYQ year must be between 1970 and 2100.");
    }
    const pyqExamVal = clean(row.pyq_exam) || null;
    const pyqPaperVal = clean(row.pyq_paper) || null;

    const question: QuestionInput = {
      question_text: questionText,
      question_type: type as QuestionInput["question_type"],
      difficulty: difficulty as QuestionInput["difficulty"],
      source_type:
        pyqYearNum !== null
          ? "PREVIOUS_YEAR"
          : (source as QuestionInput["source_type"]),
      pyq_year: pyqYearNum,
      pyq_exam: pyqExamVal,
      pyq_paper: pyqPaperVal,
      explanation: normalized.explanation,
      hint: clean(row.hint),
      marks: Number.isFinite(marks) ? marks : 4,
      negative_marks: Number.isFinite(negativeMarks) ? negativeMarks : 1,
      tags,
      is_group_question: isGroup,
      topic_ids: mapped.topicIds,
      publish: publishImmediately,
      ...(type === "NUMERICAL" ? { answer_text: answerText } : { options }),
    };

    return {
      rowNumber: index + 2,
      mappedLabels: mapped.labels,
      question,
      errors,
    };
  });
}

export default function BulkQuestionUploadWorkspace({
  mode,
}: {
  mode: "super-admin" | "school-admin";
}) {
  const isSchool = mode === "school-admin";
  const backHref = isSchool
    ? "/school-admin/question-bank"
    : "/admin/question-bank";
  const importEndpoint = isSchool
    ? "/school-admin/questions/bulk-import"
    : "/cms/questions/bulk-import";

  const [exams, setExams] = useState<Item[]>([]);
  const [curricula, setCurricula] = useState<Item[]>([]);
  const [grades, setGrades] = useState<Item[]>([]);
  const [subjects, setSubjects] = useState<Item[]>([]);
  const [chapters, setChapters] = useState<Item[]>([]);
  const [topics, setTopics] = useState<Item[]>([]);
  const [topicIndex, setTopicIndex] = useState<TopicIndexItem[]>([]);

  // Cascading pickers + multi-grade selection
  const [examId, setExamId] = useState("");
  const [curriculumId, setCurriculumId] = useState("");
  const [primaryGradeId, setPrimaryGradeId] = useState("");
  const [checkedGradeIds, setCheckedGradeIds] = useState<string[]>([]);
  const [subjectId, setSubjectId] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [topicId, setTopicId] = useState("");
  const [fallbackTopicIds, setFallbackTopicIds] = useState<string[]>([]);

  // School syllabus raw data (when mode === "school-admin")
  const [schoolSyllabus, setSchoolSyllabus] = useState<{
    exams: Array<{ id: string; name: string; code: string }>;
    curricula: Array<{ id: string; exam_id: string; name: string }>;
    grades: Array<{ id: string; name: string; code: string; sequence: number }>;
    subjects: Array<{ id: string; name: string; code: string }>;
    curriculumSubjects: Array<{
      id: string;
      curriculum_id: string;
      subject_id: string;
      grade_id: string | null;
    }>;
    chapters: Array<{ id: string; curriculum_subject_id: string; name: string }>;
    topics: Array<{ id: string; chapter_id: string; name: string }>;
  } | null>(null);

  const [publishImmediately, setPublishImmediately] = useState(isSchool);
  const [forceFallback, setForceFallback] = useState(false);
  const [fileName, setFileName] = useState("");
  const [fileFormat, setFileFormat] = useState("");
  const [rawRows, setRawRows] = useState<Record<string, unknown>[]>([]);
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (isSchool) {
      void apiFetch<typeof schoolSyllabus>("/school-admin/syllabus")
        .then((syl) => {
          if (!syl) return;
          setSchoolSyllabus(syl);
          setExams(syl.exams ?? []);

          const examMap = new Map(syl.exams.map((e) => [e.id, e]));
          const currMap = new Map(syl.curricula.map((c) => [c.id, c]));
          const gradeMap = new Map(syl.grades.map((g) => [g.id, g]));
          const subMap = new Map(syl.subjects.map((s) => [s.id, s]));
          const csMap = new Map(syl.curriculumSubjects.map((m) => [m.id, m]));
          const chMap = new Map(syl.chapters.map((ch) => [ch.id, ch]));

          const indexItems: TopicIndexItem[] = [];
          for (const t of syl.topics) {
            const ch = chMap.get(t.chapter_id);
            const cs = ch ? csMap.get(ch.curriculum_subject_id) : null;
            const sub = cs ? subMap.get(cs.subject_id) : null;
            const cur = cs ? currMap.get(cs.curriculum_id) : null;
            const ex = cur ? examMap.get(cur.exam_id) : null;
            const gr = cs?.grade_id ? gradeMap.get(cs.grade_id) : null;
            if (!ch || !sub || !cur || !ex) continue;
            indexItems.push({
              topic_id: t.id,
              topic_name: t.name,
              chapter_id: ch.id,
              chapter_name: ch.name,
              subject_id: sub.id,
              subject_name: sub.name,
              subject_code: sub.code,
              grade_id: gr?.id ?? null,
              grade_name: gr?.name ?? "All Grades",
              curriculum_id: cur.id,
              curriculum_name: cur.name,
              exam_id: ex.id,
              exam_name: ex.name,
              exam_code: ex.code,
            });
          }
          setTopicIndex(indexItems);
        })
        .catch((err) => setError(err.message));
    } else {
      void Promise.all([
        apiFetch<Item[]>("/cms/exams"),
        apiFetch<TopicIndexItem[]>("/cms/syllabus/topic-index"),
      ])
        .then(([examData, indexData]) => {
          setExams(Array.isArray(examData) ? examData : []);
          setTopicIndex(Array.isArray(indexData) ? indexData : []);
        })
        .catch((err) => setError(err.message));
    }
  }, [isSchool]);

  useEffect(() => {
    if (rawRows.length > 0) {
      setRows(
        validateRows(
          rawRows,
          fallbackTopicIds,
          topicIndex,
          publishImmediately,
          isSchool ? "TEACHER_CREATED" : "IMPORTED",
          forceFallback
        )
      );
    }
  }, [
    rawRows,
    fallbackTopicIds,
    topicIndex,
    publishImmediately,
    isSchool,
    forceFallback,
  ]);

  async function loadCurricula(id: string) {
    setExamId(id);
    setCurriculumId("");
    setPrimaryGradeId("");
    setCheckedGradeIds([]);
    setSubjectId("");
    setChapterId("");
    setTopicId("");
    setCurricula([]);
    setGrades([]);
    setSubjects([]);
    setChapters([]);
    setTopics([]);
    if (!id) return;

    if (isSchool && schoolSyllabus) {
      setCurricula(schoolSyllabus.curricula.filter((c) => c.exam_id === id));
      return;
    }

    setLoadingOptions(true);
    try {
      const data = await apiFetch<Item[]>(`/cms/curricula?examId=${id}`);
      setCurricula(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load curricula.");
    } finally {
      setLoadingOptions(false);
    }
  }

  async function loadGrades(id: string) {
    setCurriculumId(id);
    setPrimaryGradeId("");
    setCheckedGradeIds([]);
    setSubjectId("");
    setChapterId("");
    setTopicId("");
    setGrades([]);
    setSubjects([]);
    setChapters([]);
    setTopics([]);
    if (!id) return;

    if (isSchool && schoolSyllabus) {
      setGrades(schoolSyllabus.grades);
      return;
    }

    setLoadingOptions(true);
    try {
      const data = await apiFetch<Item[]>(`/cms/grades?curriculumId=${id}`);
      setGrades(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load grades.");
    } finally {
      setLoadingOptions(false);
    }
  }

  async function loadSubjects(id: string) {
    setPrimaryGradeId(id);
    if (id && !checkedGradeIds.includes(id)) {
      setCheckedGradeIds((prev) => [...prev, id]);
    }
    setSubjectId("");
    setChapterId("");
    setTopicId("");
    setSubjects([]);
    setChapters([]);
    setTopics([]);
    if (!id || !curriculumId) return;

    if (isSchool && schoolSyllabus) {
      const subIds = new Set(
        schoolSyllabus.curriculumSubjects
          .filter(
            (cs) =>
              cs.curriculum_id === curriculumId &&
              (!cs.grade_id || cs.grade_id === id)
          )
          .map((cs) => cs.subject_id)
      );
      setSubjects(schoolSyllabus.subjects.filter((s) => subIds.has(s.id)));
      return;
    }

    setLoadingOptions(true);
    try {
      const data = await apiFetch<Item[]>(
        `/cms/subjects?curriculumId=${curriculumId}&gradeId=${id}`
      );
      setSubjects(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load subjects.");
    } finally {
      setLoadingOptions(false);
    }
  }

  async function loadChapters(id: string) {
    setSubjectId(id);
    setChapterId("");
    setTopicId("");
    setTopics([]);
    if (!id) return;

    if (isSchool && schoolSyllabus) {
      const csIds = new Set(
        schoolSyllabus.curriculumSubjects
          .filter(
            (cs) =>
              cs.curriculum_id === curriculumId &&
              cs.subject_id === id &&
              (!primaryGradeId || !cs.grade_id || cs.grade_id === primaryGradeId)
          )
          .map((cs) => cs.id)
      );
      setChapters(
        schoolSyllabus.chapters.filter((ch) =>
          csIds.has(ch.curriculum_subject_id)
        )
      );
      return;
    }

    setLoadingOptions(true);
    try {
      const data = await apiFetch<Item[]>(
        `/cms/chapters?subjectId=${id}&curriculumId=${curriculumId}&gradeId=${primaryGradeId}`
      );
      setChapters(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load chapters.");
    } finally {
      setLoadingOptions(false);
    }
  }

  async function loadTopics(id: string) {
    setChapterId(id);
    setTopicId("");
    if (!id) return;

    if (isSchool && schoolSyllabus) {
      setTopics(schoolSyllabus.topics.filter((t) => t.chapter_id === id));
      return;
    }

    setLoadingOptions(true);
    try {
      const data = await apiFetch<Item[]>(`/cms/topics?chapterId=${id}`);
      setTopics(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load topics.");
    } finally {
      setLoadingOptions(false);
    }
  }

  function addTargetAcrossCheckedGrades() {
    if (!topicId) return;
    const selectedTopic = topicIndex.find((t) => t.topic_id === topicId);
    if (!selectedTopic) {
      setFallbackTopicIds((prev) => [...new Set([...prev, topicId])]);
      return;
    }

    const gradeSet = new Set(
      checkedGradeIds.length > 0
        ? checkedGradeIds
        : primaryGradeId
          ? [primaryGradeId]
          : []
    );

    const matchingMultiGradeIds = topicIndex
      .filter(
        (t) =>
          t.topic_name.toLowerCase() === selectedTopic.topic_name.toLowerCase() &&
          t.chapter_name.toLowerCase() ===
            selectedTopic.chapter_name.toLowerCase() &&
          t.subject_name.toLowerCase() ===
            selectedTopic.subject_name.toLowerCase() &&
          t.exam_code === selectedTopic.exam_code &&
          (!gradeSet.size || !t.grade_id || gradeSet.has(t.grade_id))
      )
      .map((t) => t.topic_id);

    const toAdd =
      matchingMultiGradeIds.length > 0 ? matchingMultiGradeIds : [topicId];
    setFallbackTopicIds((prev) => [...new Set([...prev, ...toAdd])]);
  }

  async function handleFile(file?: File) {
    if (!file) return;
    setError("");
    setSuccess("");
    setRawRows([]);
    setRows([]);
    setFileName(file.name);
    setFileFormat("");

    setParsing(true);
    try {
      const { rows: parsed, sourceFormat } = await parseQuestionUploadFile(file);
      if (!parsed.length) {
        throw new Error(
          "No questions could be read from this file. Check the template formatting."
        );
      }
      if (parsed.length > 500) {
        throw new Error("Maximum 500 questions per upload.");
      }

      setFileFormat(sourceFormat);
      setRawRows(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to process file.");
    } finally {
      setParsing(false);
    }
  }

  const validCount = useMemo(
    () => rows.filter((row) => row.errors.length === 0).length,
    [rows]
  );
  const invalidCount = rows.length - validCount;

  function downloadErrorReport() {
    const invalidRows = rows.filter((r) => r.errors.length > 0);
    if (!invalidRows.length) return;
    const csvRows = [
      ["Row", "Question", "Mapped Grades & Topics", "Errors"],
      ...invalidRows.map((r) => [
        String(r.rowNumber),
        r.question.question_text,
        r.mappedLabels.join(" | "),
        r.errors.join("; "),
      ]),
    ];
    const csv = csvRows
      .map((line) =>
        line.map((val) => `"${String(val).replace(/"/g, '""')}"`).join(",")
      )
      .join("\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "question-import-errors.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function importQuestions() {
    if (!rows.length || invalidCount > 0) return;
    setImporting(true);
    setError("");
    setSuccess("");
    try {
      const result = await apiFetch<{ imported_count?: number }>(
        importEndpoint,
        {
          method: "POST",
          body: JSON.stringify({
            questions: rows.map((row) => row.question),
          }),
        }
      );
      setSuccess(
        isSchool
          ? `Successfully imported ${result.imported_count ?? rows.length} school-specific questions (${publishImmediately ? "published & active" : "saved as drafts"}).`
          : `Successfully imported ${result.imported_count ?? rows.length} questions into the Master Question Bank as drafts.`
      );
      setRawRows([]);
      setRows([]);
      setFileName("");
      setFileFormat("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed.");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-10">
      <div>
        <Link
          href={backHref}
          className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-blue-700"
        >
          <ArrowLeft size={16} />
          Back to Question Bank
        </Link>
        <p className="text-sm font-semibold text-blue-700">
          {isSchool ? "SCHOOL WORKSPACE / QUESTION BANK" : "SUPER ADMIN / LEARNING"}
        </p>
        <h1 className="mt-1 text-3xl font-bold text-slate-900">
          {isSchool
            ? "Bulk Upload School-Specific Questions"
            : "Bulk Question Upload (Multi-Grade & Multi-Format)"}
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Import questions from Excel (.xlsx/.xls), CSV, Word (.docx/.doc), TXT,
          or JSON. Map each question to one or multiple grades simultaneously.
        </p>
      </div>

      {error && (
        <div className="flex gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={18} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="flex gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
          <CheckCircle2 size={18} className="shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Step 1: Multi-grade fallback syllabus mapping */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 font-bold text-slate-900">
              <Layers size={18} className="text-blue-700" />
              1. Default Multi-Grade Syllabus Targets (optional if mapped in file)
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Select a topic and check multiple grades (for shared concepts taught
              across grades). Questions without per-row columns map to all added
              targets below.
            </p>
          </div>
          {loadingOptions && (
            <Loader2 className="animate-spin text-blue-600" size={20} />
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <select
            value={examId}
            onChange={(e) => void loadCurricula(e.target.value)}
            className="rounded-xl border border-slate-200 p-3 text-sm"
          >
            <option value="">Select exam</option>
            {exams.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>

          <select
            value={curriculumId}
            onChange={(e) => void loadGrades(e.target.value)}
            disabled={!examId}
            className="rounded-xl border border-slate-200 p-3 text-sm disabled:bg-slate-50"
          >
            <option value="">Select curriculum</option>
            {curricula.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>

          <select
            value={primaryGradeId}
            onChange={(e) => void loadSubjects(e.target.value)}
            disabled={!curriculumId}
            className="rounded-xl border border-slate-200 p-3 text-sm disabled:bg-slate-50"
          >
            <option value="">Browse topics from grade</option>
            {grades.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>

          <select
            value={subjectId}
            onChange={(e) => void loadChapters(e.target.value)}
            disabled={!primaryGradeId}
            className="rounded-xl border border-slate-200 p-3 text-sm disabled:bg-slate-50"
          >
            <option value="">Select subject</option>
            {subjects.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>

          <select
            value={chapterId}
            onChange={(e) => void loadTopics(e.target.value)}
            disabled={!subjectId}
            className="rounded-xl border border-slate-200 p-3 text-sm disabled:bg-slate-50"
          >
            <option value="">Select chapter</option>
            {chapters.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <select
              value={topicId}
              onChange={(e) => setTopicId(e.target.value)}
              disabled={!chapterId}
              className="flex-1 rounded-xl border border-slate-200 p-3 text-sm disabled:bg-slate-50"
            >
              <option value="">Select topic</option>
              {topics.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!topicId}
              onClick={addTargetAcrossCheckedGrades}
              className="inline-flex items-center gap-1 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-400"
            >
              <Plus size={16} /> Add
            </button>
          </div>
        </div>

        {/* Multi-grade checkboxes */}
        {grades.length > 0 && (
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600">
              Also attach matching syllabus topic across these grades when
              clicking &ldquo;Add&rdquo;:
            </p>
            <div className="flex flex-wrap gap-2">
              {grades.map((g) => {
                const checked = checkedGradeIds.includes(g.id);
                return (
                  <label
                    key={g.id}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                      checked
                        ? "border-blue-500 bg-blue-50 text-blue-800"
                        : "border-slate-200 bg-white text-slate-600"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setCheckedGradeIds((prev) =>
                          prev.includes(g.id)
                            ? prev.filter((id) => id !== g.id)
                            : [...prev, g.id]
                        )
                      }
                      className="accent-blue-700"
                    />
                    {g.name}
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {fallbackTopicIds.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase text-slate-500">
                Active Fallback Targets ({fallbackTopicIds.length})
              </p>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-1 text-xs font-semibold text-blue-900">
                <input
                  type="checkbox"
                  checked={forceFallback}
                  onChange={(e) => setForceFallback(e.target.checked)}
                  className="accent-blue-700"
                />
                Apply selected default targets to ALL uploaded questions
                (override file syllabus tags)
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              {fallbackTopicIds.map((id) => {
                const t = topicIndex.find((item) => item.topic_id === id);
                return (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-900"
                  >
                    {t
                      ? `${t.exam_code} · ${t.grade_name} · ${t.subject_name} → ${t.topic_name}`
                      : id}
                    <button
                      type="button"
                      onClick={() =>
                        setFallbackTopicIds((prev) =>
                          prev.filter((item) => item !== id)
                        )
                      }
                      className="text-blue-600 hover:text-red-600"
                    >
                      <X size={13} />
                    </button>
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Step 2: File Upload & Multi-Format Templates */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-bold text-slate-900">
              2. Upload Question Document or Spreadsheet
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Accepts <strong>.xlsx, .xls, .csv, .docx, .doc, .txt, .json</strong>.
              Columns:{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
                Grade, Subject, Chapter, Topic, Exam, level, marks, penality,
                Question type, Question, option1, option2, option3, option4,
                Answer, Explanation
              </code>
              . Comma-separated grades (e.g.{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
                Class 11, Class 12
              </code>
              ) map a question to multiple grades at once.
            </p>
          </div>

          <div className="flex flex-col items-start gap-1.5 sm:items-end">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={publishImmediately}
                onChange={(e) => setPublishImmediately(e.target.checked)}
                className="h-4 w-4 accent-blue-700"
              />
              Publish imported questions immediately
            </label>
            {!isSchool && (
              <span className="text-[11px] text-slate-500">
                Unchecked saves as <strong>Draft</strong> for review; checked publishes live across all schools &amp; student logins.
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={downloadExcelTemplate}
            className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/50 px-4 py-2.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
          >
            <Download size={15} />
            Excel Template (.xlsx)
          </button>
          <button
            type="button"
            onClick={downloadWordTemplate}
            className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/50 px-4 py-2.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
          >
            <FileText size={15} />
            Word Template (.docx)
          </button>
          <button
            type="button"
            onClick={downloadJsonTemplate}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download size={15} />
            JSON Template (.json)
          </button>
        </div>

        <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-11 text-center transition hover:border-blue-400 hover:bg-blue-50/40">
          {parsing ? (
            <Loader2 size={34} className="animate-spin text-blue-600" />
          ) : (
            <Upload size={34} className="text-blue-600" />
          )}
          <span className="mt-3 font-semibold text-slate-800">
            {parsing
              ? "Parsing file..."
              : "Drop or choose Excel, CSV, Word (.docx/.doc), TXT, or JSON"}
          </span>
          <span className="mt-1 text-xs text-slate-500">
            Maximum 500 questions per batch · Supports tables and Q1./A)/B)/Answer: text blocks in Word
          </span>
          <input
            type="file"
            accept=".xlsx,.xls,.csv,.docx,.doc,.txt,.md,.json"
            className="hidden"
            disabled={parsing}
            onChange={(e) => {
              void handleFile(e.target.files?.[0]);
              e.currentTarget.value = "";
            }}
          />
        </label>

        {fileName && (
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex items-center gap-2.5 text-sm text-slate-700">
              <FileSpreadsheet className="text-emerald-600" size={20} />
              <span className="font-semibold">{fileName}</span>
              {fileFormat && (
                <span className="rounded bg-blue-100 px-2 py-0.5 text-xs font-bold text-blue-800">
                  {fileFormat}
                </span>
              )}
              <span className="text-xs text-slate-500">
                ({rows.length} questions detected)
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setRawRows([]);
                setRows([]);
                setFileName("");
                setFileFormat("");
                setError("");
                setSuccess("");
              }}
              className="text-slate-400 hover:text-red-600"
              aria-label="Remove uploaded file"
            >
              <Trash2 size={18} />
            </button>
          </div>
        )}
      </section>

      {/* Step 3: Preview & Validate */}
      {rows.length > 0 && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-bold text-slate-900">
                3. Preview, Grade Mapping &amp; Validation
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Inspect detected questions and their multi-grade syllabus
                mappings before importing.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="rounded-lg bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-700">
                {validCount} Valid
              </span>
              <span className="rounded-lg bg-red-50 px-3 py-1.5 font-semibold text-red-700">
                {invalidCount} Errors
              </span>
              {invalidCount > 0 && (
                <button
                  type="button"
                  onClick={downloadErrorReport}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                  <Download size={14} /> Error Report
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-3">Row</th>
                  <th className="px-3 py-3">Question</th>
                  <th className="px-3 py-3">Mapped Grades &amp; Topics</th>
                  <th className="px-3 py-3">Type &amp; Marks</th>
                  <th className="px-3 py-3">Validation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.rowNumber} className="align-top hover:bg-slate-50/70">
                    <td className="px-3 py-3.5 text-xs font-semibold text-slate-500">
                      #{row.rowNumber}
                    </td>
                    <td className="max-w-sm px-3 py-3.5">
                      <p className="line-clamp-3 font-medium text-slate-800">
                        {row.question.question_text || "(Empty question)"}
                      </p>
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="flex flex-wrap gap-1">
                        {row.mappedLabels.map((lbl, idx) => (
                          <span
                            key={`${lbl}-${idx}`}
                            className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700"
                          >
                            {lbl}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-3.5 text-xs text-slate-600">
                      <p className="font-semibold">
                        {row.question.question_type.replaceAll("_", " ")}
                      </p>
                      <p className="text-slate-500">
                        {row.question.difficulty} · +{row.question.marks}/-
                        {row.question.negative_marks}
                      </p>
                    </td>
                    <td className="px-3 py-3.5">
                      {row.errors.length === 0 ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 size={15} /> Ready
                        </span>
                      ) : (
                        <ul className="list-inside list-disc space-y-1 text-xs text-red-600">
                          {row.errors.map((errMsg) => (
                            <li key={errMsg}>{errMsg}</li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col justify-between gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center">
            <p className="text-sm text-slate-500">
              All rows must pass validation before importing.
            </p>
            <button
              type="button"
              onClick={() => void importQuestions()}
              disabled={
                importing || parsing || rows.length === 0 || invalidCount > 0
              }
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {importing ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <Upload size={18} />
              )}
              {importing
                ? "Importing..."
                : `Import ${validCount} Question${validCount === 1 ? "" : "s"}`}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
