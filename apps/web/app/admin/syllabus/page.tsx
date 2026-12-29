"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  BookOpen,
  Plus,
  RefreshCw,
  Pencil,
  Layers,
  ListTree,
  Loader2,
  ArrowUp,
  ArrowDown,
  Trash2,
  Power,
  X,
  Upload,
  Download,
  FileText,
  CheckCircle2,
  Search,
  ChevronDown,
  ChevronRight,
  FolderCheck,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import {
  downloadDocxTemplate,
  parseSyllabusUploadFile,
} from "@/lib/document-parser";
import { writeWatermarkedWorkbook } from "@/lib/export-watermark";

type Exam = {
  id: string;
  name: string;
  code: string;
  description?: string | null;
  is_active: boolean;
};

type Curriculum = {
  id: string;
  name: string;
  exam_id: string;
  description?: string | null;
  is_active: boolean;
};

type Grade = {
  id: string;
  name: string;
  code: string;
  sequence: number;
};

type Subject = {
  id: string;
  mapping_id: string;
  name: string;
  code: string;
  grade_id: string | null;
  is_legacy_mapping?: boolean;
  sequence: number;
};

type Chapter = {
  id: string;
  curriculum_subject_id: string;
  name: string;
  description?: string;
  sequence: number;
  is_active: boolean;
};

type Topic = {
  id: string;
  chapter_id: string;
  name: string;
  description?: string;
  sequence: number;
  is_active: boolean;
};

type OverviewChapter = {
  chapter_id: string;
  chapter_name: string;
  chapter_sequence: number;
  chapter_is_active: boolean;
  curriculum_subject_id: string;
  subject_id: string;
  subject_name: string;
  subject_code: string;
  grade_id: string | null;
  grade_name: string;
  grade_sequence: number;
  curriculum_id: string;
  curriculum_name: string;
  exam_id: string;
  exam_name: string;
  exam_code: string;
  topic_count: number;
  active_topic_count: number;
  topics: Array<{
    id: string;
    name: string;
    sequence: number;
    is_active: boolean;
  }>;
};

export default function SyllabusPage() {
  const [exams, setExams] = useState<Exam[]>([]);
  const [curricula, setCurricula] = useState<Curriculum[]>([]);
  const [allGrades, setAllGrades] = useState<Grade[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);

  const [examId, setExamId] = useState("");
  const [curriculumId, setCurriculumId] = useState("");
  const [gradeId, setGradeId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [chapterId, setChapterId] = useState("");

  // Creation inputs
  const [showNewExam, setShowNewExam] = useState(false);
  const [newExamName, setNewExamName] = useState("");
  const [newExamCode, setNewExamCode] = useState("");
  const [showNewCurriculum, setShowNewCurriculum] = useState(false);
  const [newCurriculumName, setNewCurriculumName] = useState("");
  const [assignGradeId, setAssignGradeId] = useState("");

  const [subjectName, setSubjectName] = useState("");
  const [subjectCode, setSubjectCode] = useState("");
  const [chapterName, setChapterName] = useState("");
  const [chapterDescription, setChapterDescription] = useState("");
  const [topicName, setTopicName] = useState("");
  const [topicDescription, setTopicDescription] = useState("");

  // Edit modal
  const [editing, setEditing] = useState<{
    kind: "chapters" | "topics" | "subjects";
    id: string;
    name: string;
    description: string;
    code?: string;
  } | null>(null);

  // Bulk syllabus upload state
  const [showBulkUpload, setShowBulkUpload] = useState(false);
  const [bulkFileName, setBulkFileName] = useState("");
  const [bulkRows, setBulkRows] = useState<
    Array<{
      exam_name: string;
      exam_code: string;
      curriculum_name: string;
      grade_name: string;
      subject_name: string;
      subject_code: string;
      chapter_name: string;
      chapter_description: string;
      topic_name: string;
      topic_description: string;
      sequence?: number;
    }>
  >([]);
  const [bulkParsing, setBulkParsing] = useState(false);
  const [bulkImporting, setBulkImporting] = useState(false);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Existing chapters overview explorer
  const [overviewChapters, setOverviewChapters] = useState<OverviewChapter[]>([]);
  const [overviewSearch, setOverviewSearch] = useState("");
  const [overviewExamFilter, setOverviewExamFilter] = useState("");
  const [overviewGradeFilter, setOverviewGradeFilter] = useState("");
  const [overviewSubjectFilter, setOverviewSubjectFilter] = useState("");
  const [expandedChapterIds, setExpandedChapterIds] = useState<Record<string, boolean>>({});
  const [showOverviewSection, setShowOverviewSection] = useState(true);
  const skipCascadeRef = useRef(false);

  async function refreshOverview() {
    try {
      const ov = await apiFetch<{
        totalChapters: number;
        totalTopics: number;
        chapters: OverviewChapter[];
      }>("/cms/syllabus/overview");
      setOverviewChapters(Array.isArray(ov?.chapters) ? ov.chapters : []);
    } catch {
      // Fallback to topic-index if running against older API build before restart
      try {
        const indexRows = await apiFetch<any[]>("/cms/syllabus/topic-index");
        const chMap = new Map<string, OverviewChapter>();
        for (const r of indexRows ?? []) {
          const existing: OverviewChapter = chMap.get(r.chapter_id) ?? {
            chapter_id: r.chapter_id,
            chapter_name: r.chapter_name,
            chapter_sequence: 1,
            chapter_is_active: true,
            curriculum_subject_id: "",
            subject_id: r.subject_id,
            subject_name: r.subject_name,
            subject_code: r.subject_code,
            grade_id: r.grade_id,
            grade_name: r.grade_name,
            grade_sequence: r.grade_sequence ?? 0,
            curriculum_id: r.curriculum_id,
            curriculum_name: r.curriculum_name,
            exam_id: r.exam_id,
            exam_name: r.exam_name,
            exam_code: r.exam_code,
            topic_count: 0,
            active_topic_count: 0,
            topics: [],
          };
          existing.topics.push({
            id: r.topic_id,
            name: r.topic_name,
            sequence: existing.topics.length + 1,
            is_active: true,
          });
          existing.topic_count = existing.topics.length;
          existing.active_topic_count = existing.topics.length;
          chMap.set(r.chapter_id, existing);
        }
        setOverviewChapters(Array.from(chMap.values()));
      } catch {
        // Ignore overview load error so main workspace stays usable
      }
    }
  }

  async function loadExams() {
    setLoading(true);
    setError("");
    try {
      const [examData, gradeData] = await Promise.all([
        apiFetch<Exam[]>("/cms/exams"),
        apiFetch<Grade[]>("/cms/grades"),
      ]);
      setExams(Array.isArray(examData) ? examData : []);
      setAllGrades(Array.isArray(gradeData) ? gradeData : []);
      await refreshOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load exams.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadExams();
  }, []);

  async function refreshCurricula(targetExamId: string) {
    if (!targetExamId) {
      setCurricula([]);
      return;
    }
    const data = await apiFetch<Curriculum[]>(
      `/cms/curricula?examId=${encodeURIComponent(targetExamId)}`
    );
    setCurricula(Array.isArray(data) ? data : []);
  }

  async function refreshGrades(targetCurriculumId: string) {
    if (!targetCurriculumId) {
      setGrades([]);
      return;
    }
    const data = await apiFetch<Grade[]>(
      `/cms/grades?curriculumId=${encodeURIComponent(targetCurriculumId)}`
    );
    setGrades(Array.isArray(data) ? data : []);
  }

  async function refreshSubjects(targetCurrId: string, targetGradeId: string) {
    if (!targetCurrId || !targetGradeId) {
      setSubjects([]);
      return;
    }
    const data = await apiFetch<Subject[]>(
      `/cms/subjects?curriculumId=${encodeURIComponent(
        targetCurrId
      )}&gradeId=${encodeURIComponent(targetGradeId)}`
    );
    setSubjects(Array.isArray(data) ? data : []);
  }

  async function refreshChapters(
    targetSubId: string,
    targetCurrId: string,
    targetGradeId: string
  ) {
    if (!targetSubId || !targetCurrId || !targetGradeId) {
      setChapters([]);
      return;
    }
    const data = await apiFetch<Chapter[]>(
      `/cms/chapters?subjectId=${encodeURIComponent(
        targetSubId
      )}&curriculumId=${encodeURIComponent(
        targetCurrId
      )}&gradeId=${encodeURIComponent(targetGradeId)}&includeInactive=true`
    );
    setChapters(Array.isArray(data) ? data : []);
  }

  async function refreshTopics(targetChapterId: string) {
    if (!targetChapterId) {
      setTopics([]);
      return;
    }
    const data = await apiFetch<Topic[]>(
      `/cms/topics?chapterId=${encodeURIComponent(
        targetChapterId
      )}&includeInactive=true`
    );
    setTopics(Array.isArray(data) ? data : []);
  }

  useEffect(() => {
    if (skipCascadeRef.current) return;
    setCurriculumId("");
    setGradeId("");
    setSubjectId("");
    setChapterId("");
    setGrades([]);
    setSubjects([]);
    setChapters([]);
    setTopics([]);
    void refreshCurricula(examId).catch((err) => setError(err.message));
  }, [examId]);

  useEffect(() => {
    if (skipCascadeRef.current) return;
    setGradeId("");
    setSubjectId("");
    setChapterId("");
    setSubjects([]);
    setChapters([]);
    setTopics([]);
    void refreshGrades(curriculumId).catch((err) => setError(err.message));
  }, [curriculumId]);

  useEffect(() => {
    if (skipCascadeRef.current) return;
    setSubjectId("");
    setChapterId("");
    setChapters([]);
    setTopics([]);
    void refreshSubjects(curriculumId, gradeId).catch((err) =>
      setError(err.message)
    );
  }, [curriculumId, gradeId]);

  useEffect(() => {
    if (skipCascadeRef.current) return;
    setChapterId("");
    setTopics([]);
    void refreshChapters(subjectId, curriculumId, gradeId).catch((err) =>
      setError(err.message)
    );
  }, [curriculumId, gradeId, subjectId]);

  useEffect(() => {
    if (skipCascadeRef.current) return;
    void refreshTopics(chapterId).catch((err) => setError(err.message));
  }, [chapterId]);

  async function jumpToChapter(item: OverviewChapter) {
    setError("");
    try {
      const targetGradeId = item.grade_id ?? "";
      const [currs, grds, subs, chaps, tops] = await Promise.all([
        apiFetch<Curriculum[]>(
          `/cms/curricula?examId=${encodeURIComponent(item.exam_id)}`
        ),
        apiFetch<Grade[]>(
          `/cms/grades?curriculumId=${encodeURIComponent(item.curriculum_id)}`
        ),
        targetGradeId
          ? apiFetch<Subject[]>(
              `/cms/subjects?curriculumId=${encodeURIComponent(
                item.curriculum_id
              )}&gradeId=${encodeURIComponent(targetGradeId)}`
            )
          : Promise.resolve([]),
        targetGradeId
          ? apiFetch<Chapter[]>(
              `/cms/chapters?subjectId=${encodeURIComponent(
                item.subject_id
              )}&curriculumId=${encodeURIComponent(
                item.curriculum_id
              )}&gradeId=${encodeURIComponent(targetGradeId)}&includeInactive=true`
            )
          : Promise.resolve([]),
        apiFetch<Topic[]>(
          `/cms/topics?chapterId=${encodeURIComponent(
            item.chapter_id
          )}&includeInactive=true`
        ),
      ]);

      skipCascadeRef.current = true;
      setCurricula(Array.isArray(currs) ? currs : []);
      setGrades(Array.isArray(grds) ? grds : []);
      setSubjects(Array.isArray(subs) ? subs : []);
      setChapters(Array.isArray(chaps) ? chaps : []);
      setTopics(Array.isArray(tops) ? tops : []);
      setExamId(item.exam_id);
      setCurriculumId(item.curriculum_id);
      setGradeId(targetGradeId);
      setSubjectId(item.subject_id);
      setChapterId(item.chapter_id);
      setTimeout(() => {
        skipCascadeRef.current = false;
      }, 0);
    } catch (err) {
      skipCascadeRef.current = false;
      setError(
        err instanceof Error ? err.message : "Unable to open selected chapter."
      );
    }
  }

  async function createExam(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const created = await apiFetch<Exam>("/cms/syllabus/exams", {
        method: "POST",
        body: JSON.stringify({
          name: newExamName.trim(),
          code: newExamCode.trim().toUpperCase(),
        }),
      });
      setNewExamName("");
      setNewExamCode("");
      setShowNewExam(false);
      await loadExams();
      setExamId(created.id);
      setMessage("Exam created successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create exam.");
    } finally {
      setSaving(false);
    }
  }

  async function createCurriculum(e: React.FormEvent) {
    e.preventDefault();
    if (!examId) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const created = await apiFetch<Curriculum>("/cms/syllabus/curricula", {
        method: "POST",
        body: JSON.stringify({
          exam_id: examId,
          name: newCurriculumName.trim(),
        }),
      });
      setNewCurriculumName("");
      setShowNewCurriculum(false);
      await refreshCurricula(examId);
      setCurriculumId(created.id);
      setMessage("Curriculum created successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create curriculum."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleAssignGrade() {
    if (!curriculumId || !assignGradeId) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await apiFetch(`/cms/syllabus/curricula/${curriculumId}/grades`, {
        method: "POST",
        body: JSON.stringify({
          grade_id: assignGradeId,
          sequence: grades.length + 1,
        }),
      });
      setAssignGradeId("");
      await refreshGrades(curriculumId);
      setMessage("Grade assigned to curriculum.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to assign grade.");
    } finally {
      setSaving(false);
    }
  }

  async function createSubject(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await apiFetch("/cms/syllabus/subjects", {
        method: "POST",
        body: JSON.stringify({
          exam_id: examId,
          curriculum_id: curriculumId,
          grade_id: gradeId,
          name: subjectName.trim(),
          code: subjectCode.trim().toUpperCase(),
          sequence: subjects.length + 1,
        }),
      });
      setSubjectName("");
      setSubjectCode("");
      await refreshSubjects(curriculumId, gradeId);
      setMessage("Subject added successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to add subject.");
    } finally {
      setSaving(false);
    }
  }

  async function createChapter(e: React.FormEvent) {
    e.preventDefault();
    const selectedSubject = subjects.find((s) => s.id === subjectId);
    if (!selectedSubject?.mapping_id) {
      setError("The selected subject mapping was not found.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");
    try {
      await apiFetch("/cms/syllabus/chapters", {
        method: "POST",
        body: JSON.stringify({
          curriculum_subject_id: selectedSubject.mapping_id,
          name: chapterName.trim(),
          description: chapterDescription.trim(),
          sequence: chapters.length + 1,
        }),
      });
      setChapterName("");
      setChapterDescription("");
      await refreshChapters(subjectId, curriculumId, gradeId);
      void refreshOverview();
      setMessage("Chapter created successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create chapter."
      );
    } finally {
      setSaving(false);
    }
  }

  async function createTopic(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await apiFetch("/cms/syllabus/topics", {
        method: "POST",
        body: JSON.stringify({
          chapter_id: chapterId,
          name: topicName.trim(),
          description: topicDescription.trim(),
          sequence: topics.length + 1,
        }),
      });
      setTopicName("");
      setTopicDescription("");
      await refreshTopics(chapterId);
      void refreshOverview();
      setMessage("Topic created successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create topic.");
    } finally {
      setSaving(false);
    }
  }

  async function saveEditedItem(e: React.FormEvent) {
    e.preventDefault();
    if (!editing || !editing.name.trim()) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      if (editing.kind === "subjects") {
        await apiFetch(`/cms/syllabus/subjects/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            name: editing.name.trim(),
            code: editing.code?.trim().toUpperCase(),
          }),
        });
        await refreshSubjects(curriculumId, gradeId);
      } else {
        await apiFetch(`/cms/syllabus/${editing.kind}/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            name: editing.name.trim(),
            description: editing.description.trim(),
          }),
        });
        if (editing.kind === "chapters") {
          await refreshChapters(subjectId, curriculumId, gradeId);
        } else {
          await refreshTopics(chapterId);
        }
      }
      setEditing(null);
      void refreshOverview();
      setMessage("Updated successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update item.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(type: "chapters" | "topics", item: Chapter | Topic) {
    setError("");
    setMessage("");
    try {
      await apiFetch(`/cms/syllabus/${type}/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !item.is_active }),
      });
      if (type === "chapters") {
        await refreshChapters(subjectId, curriculumId, gradeId);
      } else {
        await refreshTopics(chapterId);
      }
      void refreshOverview();
      setMessage(
        `${type === "chapters" ? "Chapter" : "Topic"} ${
          item.is_active ? "deactivated" : "activated"
        }.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update status.");
    }
  }

  async function reorderItem(
    type: "chapters" | "topics",
    list: Array<Chapter | Topic>,
    index: number,
    direction: -1 | 1
  ) {
    const swapIndex = index + direction;
    if (swapIndex < 0 || swapIndex >= list.length) return;
    const current = list[index];
    const neighbor = list[swapIndex];
    setError("");
    try {
      await Promise.all([
        apiFetch(`/cms/syllabus/${type}/${current.id}`, {
          method: "PATCH",
          body: JSON.stringify({ sequence: neighbor.sequence }),
        }),
        apiFetch(`/cms/syllabus/${type}/${neighbor.id}`, {
          method: "PATCH",
          body: JSON.stringify({ sequence: current.sequence }),
        }),
      ]);
      if (type === "chapters") {
        await refreshChapters(subjectId, curriculumId, gradeId);
      } else {
        await refreshTopics(chapterId);
      }
      void refreshOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reorder.");
    }
  }

  async function removeSubjectMapping(mappingId: string) {
    if (!window.confirm("Remove this subject mapping from the selected grade?")) {
      return;
    }
    setError("");
    setMessage("");
    try {
      await apiFetch(`/cms/syllabus/subjects/${mappingId}`, {
        method: "DELETE",
      });
      if (subjects.find((s) => s.mapping_id === mappingId)?.id === subjectId) {
        setSubjectId("");
      }
      await refreshSubjects(curriculumId, gradeId);
      setMessage("Subject mapping removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to remove mapping.");
    }
  }

  function downloadSyllabusExcelTemplate() {
    const sample = [
      {
        exam_name: "JEE Main & Advanced",
        exam_code: "JEE",
        curriculum_name: "JEE Main 2026",
        grade_name: "Class 11",
        subject_name: "Physics",
        subject_code: "PHY",
        chapter_name: "Laws of Motion",
        chapter_description: "Newtonian mechanics and free body diagrams",
        topic_name: "Newton's Second Law",
        topic_description: "F = dp/dt and applications",
        sequence: 1,
      },
      {
        exam_name: "JEE Main & Advanced",
        exam_code: "JEE",
        curriculum_name: "JEE Main 2026",
        grade_name: "Class 11, Class 12",
        subject_name: "Physics",
        subject_code: "PHY",
        chapter_name: "Ray Optics & Wave Optics",
        chapter_description: "Geometrical and physical optics",
        topic_name: "Snell's Law & Total Internal Reflection",
        topic_description: "Refraction across plane and curved surfaces",
        sequence: 1,
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    ws["!cols"] = Array(11).fill({ wch: 22 });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Syllabus");
    writeWatermarkedWorkbook(wb, "Prayas_Prep_Syllabus_Template.xlsx", {
      documentTitle: "Prayas Prep Syllabus Upload Template",
      isTemplate: true,
    });
  }

  function downloadSyllabusDocxTemplate() {
    downloadDocxTemplate(
      "Prayas_Prep_Syllabus_Template.docx",
      "Prayas Prep - Bulk Syllabus Upload Template",
      [
        "Fill in syllabus rows below. You may put multiple comma-separated grades in grade_name (e.g., Class 11, Class 12) to map topics across grades automatically.",
      ],
      [
        "exam_code",
        "exam_name",
        "curriculum_name",
        "grade_name",
        "subject_name",
        "subject_code",
        "chapter_name",
        "topic_name",
        "topic_description",
      ],
      [
        [
          "JEE",
          "JEE Main",
          "JEE Main 2026",
          "Class 11",
          "Physics",
          "PHY",
          "Kinematics",
          "Motion in 1D & Projectile Motion",
          "Equations of motion under uniform acceleration",
        ],
        [
          "FOUNDATION",
          "IIT Foundation",
          "IIT Foundation 2026",
          "Class 8, Class 9, Class 10",
          "Mathematics",
          "MATH",
          "Quadratic Equations",
          "Nature of Roots & Discriminant",
          "Real and complex root conditions",
        ],
      ]
    );
  }

  async function handleBulkSyllabusFile(file?: File) {
    if (!file) return;
    setError("");
    setMessage("");
    setBulkFileName(file.name);
    setBulkRows([]);
    setBulkParsing(true);
    try {
      const { rows } = await parseSyllabusUploadFile(file);
      if (!rows.length) {
        throw new Error("The uploaded file contains no syllabus rows.");
      }

      const activeExam = exams.find((ex) => ex.id === examId);
      const activeCurr = curricula.find((c) => c.id === curriculumId);
      const activeGrade = grades.find((g) => g.id === gradeId);

      const mapped = rows.map((r) => ({
        exam_name: String(r.exam_name || r.exam || activeExam?.name || "").trim(),
        exam_code: String(r.exam_code || activeExam?.code || "").trim(),
        curriculum_name: String(
          r.curriculum_name || r.curriculum || activeCurr?.name || ""
        ).trim(),
        grade_name: String(
          r.grade_name || r.grades || r.grade || activeGrade?.name || ""
        ).trim(),
        subject_name: String(r.subject_name || r.subject || "").trim(),
        subject_code: String(r.subject_code || "").trim(),
        chapter_name: String(r.chapter_name || r.chapter || "").trim(),
        chapter_description: String(r.chapter_description || "").trim(),
        topic_name: String(r.topic_name || r.topic || "").trim(),
        topic_description: String(r.topic_description || "").trim(),
        sequence: r.sequence ? Number(r.sequence) : undefined,
      }));

      const missing = mapped.findIndex(
        (m) =>
          (!m.exam_name && !m.exam_code) ||
          !m.grade_name ||
          !m.subject_name ||
          !m.chapter_name ||
          !m.topic_name
      );
      if (missing !== -1) {
        throw new Error(
          `Row ${missing + 2} is missing required fields (exam, grade, subject, chapter, or topic). Select defaults above or fill the columns.`
        );
      }

      setBulkRows(mapped);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to read syllabus file.");
    } finally {
      setBulkParsing(false);
    }
  }

  async function importBulkSyllabus() {
    if (!bulkRows.length) return;
    setBulkImporting(true);
    setError("");
    setMessage("");
    try {
      const BATCH_SIZE = 500;
      let totalTopics = 0;
      let totalChapters = 0;
      let totalSubjects = 0;
      let totalSkipped = 0;
      const totalBatches = Math.ceil(bulkRows.length / BATCH_SIZE);

      for (let i = 0; i < bulkRows.length; i += BATCH_SIZE) {
        const batch = bulkRows.slice(i, i + BATCH_SIZE);
        const batchNum = Math.floor(i / BATCH_SIZE) + 1;
        if (totalBatches > 1) {
          setMessage(`Importing batch ${batchNum} of ${totalBatches}...`);
        }

        const res = await apiFetch<{
          processed?: number;
          createdTopics?: number;
          createdChapters?: number;
          createdSubjects?: number;
          skippedExistingTopics?: number;
          created?: {
            exams?: number;
            curricula?: number;
            subjects?: number;
            chapters?: number;
            topics?: number;
          };
        }>("/cms/syllabus/bulk-import", {
          method: "POST",
          body: JSON.stringify({ rows: batch }),
        });

        totalTopics += res.createdTopics ?? res.created?.topics ?? 0;
        totalChapters += res.createdChapters ?? res.created?.chapters ?? 0;
        totalSubjects += res.createdSubjects ?? res.created?.subjects ?? 0;
        totalSkipped += res.skippedExistingTopics ?? 0;
      }

      setMessage(
        `Bulk syllabus import complete: ${totalTopics} topics, ${totalChapters} chapters, ${totalSubjects} subjects added (${totalSkipped} existing topics skipped).`
      );
      setBulkRows([]);
      setBulkFileName("");
      setShowBulkUpload(false);
      await loadExams();
      if (examId) await refreshCurricula(examId);
      if (curriculumId) await refreshGrades(curriculumId);
      if (curriculumId && gradeId) await refreshSubjects(curriculumId, gradeId);
      if (subjectId && curriculumId && gradeId) {
        await refreshChapters(subjectId, curriculumId, gradeId);
      }
      if (chapterId) await refreshTopics(chapterId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Bulk syllabus import failed."
      );
    } finally {
      setBulkImporting(false);
    }
  }

  const existingChapterTopicLookup = useMemo(() => {
    const chKeys = new Set<string>();
    const topKeys = new Set<string>();
    const norm = (v: string) => v.trim().toLowerCase();

    for (const ch of overviewChapters) {
      const eCode = norm(ch.exam_code);
      const eName = norm(ch.exam_name);
      const gName = norm(ch.grade_name);
      const gShort = gName.replace(/^(?:class|grade)\s+/i, "");
      const sName = norm(ch.subject_name);
      const sCode = norm(ch.subject_code);
      const chName = norm(ch.chapter_name);

      for (const ex of [eCode, eName]) {
        for (const gr of [gName, gShort]) {
          for (const sub of [sName, sCode]) {
            chKeys.add(`${ex}::${gr}::${sub}::${chName}`);
            for (const t of ch.topics) {
              topKeys.add(`${ex}::${gr}::${sub}::${chName}::${norm(t.name)}`);
            }
          }
        }
      }
    }
    return { chKeys, topKeys };
  }, [overviewChapters]);

  const bulkStatusStats = useMemo(() => {
    let existingChaptersCount = 0;
    let existingTopicsCount = 0;
    const norm = (v?: string) => String(v ?? "").trim().toLowerCase();

    const rowStatuses = bulkRows.map((r) => {
      const examCandidates = [norm(r.exam_code), norm(r.exam_name)].filter(Boolean);
      const subCandidates = [norm(r.subject_name), norm(r.subject_code)].filter(Boolean);
      const chName = norm(r.chapter_name);
      const topName = norm(r.topic_name);
      const gradesList = String(r.grade_name ?? "")
        .split(/[,;|]/)
        .map((s) => norm(s).replace(/^(?:class|grade)\s+/i, ""))
        .filter(Boolean);

      let hasExistingTopic = false;
      let hasExistingChapter = false;

      for (const ex of examCandidates) {
        for (const gr of gradesList) {
          for (const sub of subCandidates) {
            if (existingChapterTopicLookup.topKeys.has(`${ex}::${gr}::${sub}::${chName}::${topName}`)) {
              hasExistingTopic = true;
            }
            if (existingChapterTopicLookup.chKeys.has(`${ex}::${gr}::${sub}::${chName}`)) {
              hasExistingChapter = true;
            }
          }
        }
      }

      if (hasExistingTopic) existingTopicsCount += 1;
      else if (hasExistingChapter) existingChaptersCount += 1;

      return hasExistingTopic
        ? ("EXISTS" as const)
        : hasExistingChapter
        ? ("CHAPTER_EXISTS" as const)
        : ("NEW" as const);
    });

    return {
      rowStatuses,
      existingTopicsCount,
      existingChaptersCount,
      newRowsCount: bulkRows.length - existingTopicsCount,
    };
  }, [bulkRows, existingChapterTopicLookup]);

  const overviewFilterOptions = useMemo(() => {
    const examsSet = Array.from(
      new Set(overviewChapters.map((c) => `${c.exam_name} (${c.exam_code})`))
    ).sort();
    const gradesSet = Array.from(
      new Set(overviewChapters.map((c) => c.grade_name))
    );
    const subjectsSet = Array.from(
      new Set(overviewChapters.map((c) => c.subject_name))
    ).sort();
    return { examsSet, gradesSet, subjectsSet };
  }, [overviewChapters]);

  const filteredOverviewChapters = useMemo(() => {
    const q = overviewSearch.trim().toLowerCase();
    return overviewChapters.filter((ch) => {
      if (
        overviewExamFilter &&
        `${ch.exam_name} (${ch.exam_code})` !== overviewExamFilter
      ) {
        return false;
      }
      if (overviewGradeFilter && ch.grade_name !== overviewGradeFilter) {
        return false;
      }
      if (overviewSubjectFilter && ch.subject_name !== overviewSubjectFilter) {
        return false;
      }
      if (!q) return true;
      return (
        ch.chapter_name.toLowerCase().includes(q) ||
        ch.subject_name.toLowerCase().includes(q) ||
        ch.curriculum_name.toLowerCase().includes(q) ||
        ch.exam_name.toLowerCase().includes(q) ||
        ch.topics.some((t) => t.name.toLowerCase().includes(q))
      );
    });
  }, [
    overviewChapters,
    overviewSearch,
    overviewExamFilter,
    overviewGradeFilter,
    overviewSubjectFilter,
  ]);

  const totalTopicsCount = useMemo(
    () => overviewChapters.reduce((sum, ch) => sum + ch.topic_count, 0),
    [overviewChapters]
  );

  const selectClass =
    "mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100";
  const inputClass =
    "mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  const selectedSubject = subjects.find((s) => s.id === subjectId);
  const unassignedGrades = allGrades.filter(
    (g) => !grades.some((assigned) => assigned.id === g.id)
  );

  return (
    <div className="mx-auto max-w-7xl space-y-7">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-semibold text-blue-700">
            SUPER ADMIN / LEARNING
          </p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            Syllabus Management
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Create and organize exams, curricula, grades, subjects, chapters,
            and topics.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowBulkUpload((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#101d40] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-900"
          >
            <Upload size={16} /> Bulk Syllabus Upload
          </button>
          <button
            type="button"
            onClick={() => setShowNewExam((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-50"
          >
            <Plus size={16} /> New Exam
          </button>
          <button
            type="button"
            onClick={() => void loadExams()}
            disabled={loading}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-100 disabled:opacity-50"
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>
      </div>

      {showBulkUpload && (
        <section className="rounded-2xl border border-blue-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Bulk Syllabus Import (Excel, CSV, Word .docx, JSON)
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Upload full exam/grade/subject/chapter/topic trees at once. Supports
                comma-separated grades (e.g. <code>Class 11, Class 12</code>) in{" "}
                <code>grade_name</code>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowBulkUpload(false)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
            >
              <X size={18} />
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={downloadSyllabusExcelTemplate}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/50 px-3.5 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100"
            >
              <Download size={14} /> Excel Template (.xlsx)
            </button>
            <button
              type="button"
              onClick={downloadSyllabusDocxTemplate}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/50 px-3.5 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
            >
              <FileText size={14} /> Word Template (.docx)
            </button>
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center hover:border-blue-400 hover:bg-blue-50/40">
            {bulkParsing ? (
              <Loader2 size={28} className="animate-spin text-blue-600" />
            ) : (
              <Upload size={28} className="text-blue-600" />
            )}
            <span className="mt-2 text-sm font-semibold text-slate-800">
              {bulkFileName || "Choose syllabus .xlsx, .xls, .csv, .docx, or .json"}
            </span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv,.docx,.doc,.txt,.json"
              className="hidden"
              disabled={bulkParsing}
              onChange={(e) => {
                void handleBulkSyllabusFile(e.target.files?.[0]);
                e.currentTarget.value = "";
              }}
            />
          </label>

          {bulkRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
                    <CheckCircle2 size={16} />
                    {bulkRows.length} syllabus rows ready
                  </p>
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                    New topics: {bulkStatusStats.newRowsCount}
                  </span>
                  {bulkStatusStats.existingTopicsCount > 0 && (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                      Already uploaded (will skip): {bulkStatusStats.existingTopicsCount}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void importBulkSyllabus()}
                  disabled={bulkImporting}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {bulkImporting ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Upload size={16} />
                  )}
                  {bulkImporting ? "Importing..." : `Import ${bulkRows.length} Rows`}
                </button>
              </div>

              <div className="max-h-64 overflow-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[780px] text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Exam</th>
                      <th className="px-3 py-2">Grades</th>
                      <th className="px-3 py-2">Subject</th>
                      <th className="px-3 py-2">Chapter</th>
                      <th className="px-3 py-2">Topic</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bulkRows.slice(0, 50).map((r, idx) => {
                      const status = bulkStatusStats.rowStatuses[idx];
                      return (
                        <tr key={idx}>
                          <td className="px-3 py-2 font-semibold">
                            {r.exam_code || r.exam_name}
                          </td>
                          <td className="px-3 py-2">{r.grade_name}</td>
                          <td className="px-3 py-2">{r.subject_name}</td>
                          <td className="px-3 py-2">{r.chapter_name}</td>
                          <td className="px-3 py-2">{r.topic_name}</td>
                          <td className="px-3 py-2">
                            {status === "EXISTS" ? (
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                                Already Uploaded
                              </span>
                            ) : status === "CHAPTER_EXISTS" ? (
                              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                                Chapter Exists · New Topic
                              </span>
                            ) : (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                New
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
          {message}
        </div>
      )}

      {showNewExam && (
        <section className="rounded-2xl border border-blue-200 bg-white p-6 shadow-sm">
          <h2 className="font-bold text-slate-900">Create Exam</h2>
          <form onSubmit={createExam} className="mt-3 grid gap-3 sm:grid-cols-3">
            <input
              required
              className={inputClass}
              placeholder="Exam name (e.g. JEE Main)"
              value={newExamName}
              onChange={(e) => setNewExamName(e.target.value)}
            />
            <input
              required
              className={inputClass}
              placeholder="Exam code (e.g. JEE)"
              value={newExamCode}
              onChange={(e) => setNewExamCode(e.target.value)}
            />
            <button
              type="submit"
              disabled={saving}
              className="mt-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              Create Exam
            </button>
          </form>
        </section>
      )}

      {/* Existing Uploaded Chapters & Syllabus Explorer */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-emerald-50 p-3 text-emerald-700">
              <FolderCheck size={22} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-bold text-slate-900">
                  Existing Uploaded Chapters
                </h2>
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700">
                  {overviewChapters.length} Chapters
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                  {totalTopicsCount} Topics
                </span>
              </div>
              <p className="text-sm text-slate-500">
                Review already uploaded chapters across exams and grades to avoid duplicates or find missing topics.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowOverviewSection((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {showOverviewSection ? (
              <>
                <ChevronDown size={14} /> Hide List
              </>
            ) : (
              <>
                <ChevronRight size={14} /> Show Existing Chapters
              </>
            )}
          </button>
        </div>

        {showOverviewSection && (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  value={overviewSearch}
                  onChange={(e) => setOverviewSearch(e.target.value)}
                  placeholder="Search chapter, topic, subject..."
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <select
                value={overviewExamFilter}
                onChange={(e) => setOverviewExamFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
              >
                <option value="">All Exams</option>
                {overviewFilterOptions.examsSet.map((ex) => (
                  <option key={ex} value={ex}>
                    {ex}
                  </option>
                ))}
              </select>

              <select
                value={overviewGradeFilter}
                onChange={(e) => setOverviewGradeFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
              >
                <option value="">All Grades</option>
                {overviewFilterOptions.gradesSet.map((gr) => (
                  <option key={gr} value={gr}>
                    {gr}
                  </option>
                ))}
              </select>

              <select
                value={overviewSubjectFilter}
                onChange={(e) => setOverviewSubjectFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
              >
                <option value="">All Subjects</option>
                {overviewFilterOptions.subjectsSet.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>

            {filteredOverviewChapters.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                No existing chapters match your current filters.
              </div>
            ) : (
              <div className="max-h-96 overflow-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[820px] text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-50 uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Exam</th>
                      <th className="px-4 py-3">Grade / Curriculum</th>
                      <th className="px-4 py-3">Subject</th>
                      <th className="px-4 py-3">Chapter</th>
                      <th className="px-4 py-3">Topics</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredOverviewChapters.slice(0, 200).map((ch) => {
                      const isExpanded = Boolean(expandedChapterIds[ch.chapter_id]);
                      return (
                        <tr
                          key={ch.chapter_id}
                          className={`align-top hover:bg-slate-50/80 ${
                            chapterId === ch.chapter_id ? "bg-blue-50/40" : ""
                          }`}
                        >
                          <td className="px-4 py-3 font-semibold text-slate-800">
                            {ch.exam_name}
                            <span className="ml-1 text-[10px] font-bold text-slate-400">
                              ({ch.exam_code})
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-semibold text-slate-800">
                              {ch.grade_name}
                            </span>
                            <p className="text-[11px] text-slate-500">
                              {ch.curriculum_name}
                            </p>
                          </td>
                          <td className="px-4 py-3 font-semibold text-blue-700">
                            {ch.subject_name}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900">
                                {ch.chapter_name}
                              </span>
                              {!ch.chapter_is_active && (
                                <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                                  Inactive
                                </span>
                              )}
                            </div>
                            {isExpanded && ch.topics.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {ch.topics.map((t) => (
                                  <span
                                    key={t.id}
                                    className={`rounded-md border px-2 py-0.5 text-[11px] ${
                                      t.is_active
                                        ? "border-slate-200 bg-slate-50 text-slate-700"
                                        : "border-slate-200 bg-slate-100 text-slate-400 line-through"
                                    }`}
                                  >
                                    {t.name}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedChapterIds((prev) => ({
                                  ...prev,
                                  [ch.chapter_id]: !prev[ch.chapter_id],
                                }))
                              }
                              className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                            >
                              {ch.topic_count} topic{ch.topic_count === 1 ? "" : "s"}
                              {ch.topic_count > 0 &&
                                (isExpanded ? (
                                  <ChevronDown size={12} />
                                ) : (
                                  <ChevronRight size={12} />
                                ))}
                            </button>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => void jumpToChapter(ch)}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700"
                            >
                              Open in Editor
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {filteredOverviewChapters.length > 200 && (
                  <p className="border-t border-slate-100 bg-slate-50 px-4 py-2 text-center text-[11px] text-slate-500">
                    Showing first 200 of {filteredOverviewChapters.length} matching chapters. Use filters above to narrow down.
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </section>

      {/* Select syllabus */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-blue-50 p-3 text-blue-700">
              <BookOpen size={22} />
            </div>
            <div>
              <h2 className="font-bold text-slate-900">Select syllabus</h2>
              <p className="text-sm text-slate-500">
                Choose the exam, curriculum, and grade to manage its syllabus.
              </p>
            </div>
          </div>

          {examId && (
            <button
              type="button"
              onClick={() => setShowNewCurriculum((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Plus size={14} /> Add Curriculum
            </button>
          )}
        </div>

        {showNewCurriculum && examId && (
          <form
            onSubmit={createCurriculum}
            className="flex flex-wrap gap-3 rounded-xl bg-slate-50 p-4"
          >
            <input
              required
              className="min-w-[220px] flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm"
              placeholder="Curriculum name (e.g. JEE 2026)"
              value={newCurriculumName}
              onChange={(e) => setNewCurriculumName(e.target.value)}
            />
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white"
            >
              Save Curriculum
            </button>
          </form>
        )}

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          <label className="text-sm font-semibold text-slate-700">
            Exam
            <select
              className={selectClass}
              value={examId}
              onChange={(e) => setExamId(e.target.value)}
            >
              <option value="">Select exam</option>
              {exams.map((exam) => (
                <option key={exam.id} value={exam.id}>
                  {exam.name} ({exam.code})
                </option>
              ))}
            </select>
          </label>

          <label className="text-sm font-semibold text-slate-700">
            Curriculum
            <select
              className={selectClass}
              value={curriculumId}
              disabled={!examId}
              onChange={(e) => setCurriculumId(e.target.value)}
            >
              <option value="">Select curriculum</option>
              {curricula.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>

          <label className="text-sm font-semibold text-slate-700">
            Grade
            <select
              className={selectClass}
              value={gradeId}
              disabled={!curriculumId}
              onChange={(e) => setGradeId(e.target.value)}
            >
              <option value="">Select grade</option>
              {grades.map((grade) => (
                <option key={grade.id} value={grade.id}>
                  {grade.name}
                </option>
              ))}
            </select>
          </label>

          <label className="text-sm font-semibold text-slate-700">
            Subject
            <select
              className={selectClass}
              value={subjectId}
              disabled={!gradeId}
              onChange={(e) => setSubjectId(e.target.value)}
            >
              <option value="">Select subject</option>
              {subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                  {subject.is_legacy_mapping
                    ? " (Legacy - grade unassigned)"
                    : ""}
                </option>
              ))}
            </select>
          </label>
        </div>

        {curriculumId && unassignedGrades.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4 text-sm">
            <span className="font-medium text-slate-600">
              Assign another grade to this curriculum:
            </span>
            <select
              value={assignGradeId}
              onChange={(e) => setAssignGradeId(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="">Choose grade...</option>
              {unassignedGrades.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!assignGradeId || saving}
              onClick={() => void handleAssignGrade()}
              className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              Assign Grade
            </button>
          </div>
        )}
      </section>

      {/* Add & manage subjects */}
      {gradeId && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-indigo-50 p-3 text-indigo-700">
              <Plus size={22} />
            </div>
            <div>
              <h2 className="font-bold text-slate-900">Subjects for Grade</h2>
              <p className="text-sm text-slate-500">
                Add a subject and map it to the selected grade, or edit
                existing subjects.
              </p>
            </div>
          </div>

          <form onSubmit={createSubject} className="grid gap-4 md:grid-cols-3">
            <input
              className={inputClass}
              placeholder="Subject name (e.g. Physics)"
              value={subjectName}
              onChange={(e) => setSubjectName(e.target.value)}
              required
            />
            <input
              className={inputClass}
              placeholder="Subject code (e.g. PHY)"
              value={subjectCode}
              onChange={(e) => setSubjectCode(e.target.value)}
              required
            />
            <button
              disabled={saving}
              className="mt-2 flex items-center justify-center gap-2 rounded-xl bg-[#172b45] px-5 py-3 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50"
            >
              <Plus size={17} />
              Add subject
            </button>
          </form>

          {selectedSubject && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4 text-sm">
              <div>
                <span className="font-semibold text-slate-800">
                  Selected: {selectedSubject.name} ({selectedSubject.code})
                </span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setEditing({
                      kind: "subjects",
                      id: selectedSubject.mapping_id,
                      name: selectedSubject.name,
                      description: "",
                      code: selectedSubject.code,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-slate-100"
                >
                  <Pencil size={13} /> Edit Subject
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void removeSubjectMapping(selectedSubject.mapping_id)
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-100"
                >
                  <Trash2 size={13} /> Remove Mapping
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Chapters and topics */}
      {subjectId && (
        <section className="grid gap-6 xl:grid-cols-2">
          {/* Chapters */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-5 flex items-center gap-3">
              <div className="rounded-xl bg-blue-50 p-3 text-blue-700">
                <Layers size={22} />
              </div>
              <div>
                <h2 className="font-bold text-slate-900">Chapters</h2>
                <p className="text-sm text-slate-500">
                  Create, edit, reorder, or toggle chapters.
                </p>
              </div>
            </div>

            <form onSubmit={createChapter} className="space-y-3">
              <input
                className={inputClass}
                placeholder="Chapter name"
                value={chapterName}
                onChange={(e) => setChapterName(e.target.value)}
                required
                disabled={saving}
              />
              <textarea
                className={inputClass}
                placeholder="Chapter description (optional)"
                value={chapterDescription}
                onChange={(e) => setChapterDescription(e.target.value)}
                rows={2}
                disabled={saving}
              />
              <button
                disabled={saving}
                className="flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                <Plus size={17} />
                Add chapter
              </button>
            </form>

            <div className="mt-6 space-y-2">
              {chapters.length === 0 ? (
                <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                  No chapters found for this subject.
                </p>
              ) : (
                chapters.map((chapter, index) => (
                  <div
                    key={chapter.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-4 ${
                      chapter.is_active
                        ? "border-slate-100 bg-white"
                        : "border-slate-200 bg-slate-50 opacity-70"
                    }`}
                  >
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left"
                      onClick={() => setChapterId(chapter.id)}
                    >
                      <p className="font-semibold text-slate-800">
                        {chapter.sequence}. {chapter.name}{" "}
                        {!chapter.is_active && (
                          <span className="ml-1 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold">
                            INACTIVE
                          </span>
                        )}
                      </p>
                      {chapter.description && (
                        <p className="mt-1 text-xs text-slate-500">
                          {chapter.description}
                        </p>
                      )}
                      <p className="mt-1 text-xs text-blue-700">
                        {chapterId === chapter.id
                          ? "Selected"
                          : "Select to manage topics"}
                      </p>
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        title="Move up"
                        disabled={index === 0}
                        onClick={() =>
                          void reorderItem("chapters", chapters, index, -1)
                        }
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 disabled:opacity-30"
                      >
                        <ArrowUp size={15} />
                      </button>
                      <button
                        type="button"
                        title="Move down"
                        disabled={index === chapters.length - 1}
                        onClick={() =>
                          void reorderItem("chapters", chapters, index, 1)
                        }
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 disabled:opacity-30"
                      >
                        <ArrowDown size={15} />
                      </button>
                      <button
                        type="button"
                        title="Edit chapter"
                        onClick={() =>
                          setEditing({
                            kind: "chapters",
                            id: chapter.id,
                            name: chapter.name,
                            description: chapter.description || "",
                          })
                        }
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        title={chapter.is_active ? "Deactivate" : "Activate"}
                        onClick={() => void toggleActive("chapters", chapter)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                      >
                        <Power size={15} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Topics */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-5 flex items-center gap-3">
              <div className="rounded-xl bg-purple-50 p-3 text-purple-700">
                <ListTree size={22} />
              </div>
              <div>
                <h2 className="font-bold text-slate-900">Topics</h2>
                <p className="text-sm text-slate-500">
                  Add, edit, reorder, or toggle topics under a chapter.
                </p>
              </div>
            </div>

            {chapterId ? (
              <>
                <form onSubmit={createTopic} className="space-y-3">
                  <input
                    className={inputClass}
                    placeholder="Topic name"
                    value={topicName}
                    onChange={(e) => setTopicName(e.target.value)}
                    required
                  />
                  <textarea
                    className={inputClass}
                    placeholder="Topic description (optional)"
                    value={topicDescription}
                    onChange={(e) => setTopicDescription(e.target.value)}
                    rows={2}
                  />
                  <button
                    disabled={saving}
                    className="flex items-center gap-2 rounded-xl bg-purple-700 px-5 py-3 text-sm font-semibold text-white hover:bg-purple-800 disabled:opacity-50"
                  >
                    <Plus size={17} />
                    Add topic
                  </button>
                </form>

                <div className="mt-6 space-y-2">
                  {topics.length === 0 ? (
                    <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                      No topics found in this chapter.
                    </p>
                  ) : (
                    topics.map((topic, index) => (
                      <div
                        key={topic.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border p-4 ${
                          topic.is_active
                            ? "border-slate-100 bg-white"
                            : "border-slate-200 bg-slate-50 opacity-70"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-slate-800">
                            {topic.sequence}. {topic.name}{" "}
                            {!topic.is_active && (
                              <span className="ml-1 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold">
                                INACTIVE
                              </span>
                            )}
                          </p>
                          {topic.description && (
                            <p className="mt-1 text-xs text-slate-500">
                              {topic.description}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            title="Move up"
                            disabled={index === 0}
                            onClick={() =>
                              void reorderItem("topics", topics, index, -1)
                            }
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 disabled:opacity-30"
                          >
                            <ArrowUp size={15} />
                          </button>
                          <button
                            type="button"
                            title="Move down"
                            disabled={index === topics.length - 1}
                            onClick={() =>
                              void reorderItem("topics", topics, index, 1)
                            }
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 disabled:opacity-30"
                          >
                            <ArrowDown size={15} />
                          </button>
                          <button
                            type="button"
                            title="Edit topic"
                            onClick={() =>
                              setEditing({
                                kind: "topics",
                                id: topic.id,
                                name: topic.name,
                                description: topic.description || "",
                              })
                            }
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-purple-700"
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            title={topic.is_active ? "Deactivate" : "Activate"}
                            onClick={() => void toggleActive("topics", topic)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                          >
                            <Power size={15} />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : (
              <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-500">
                Select a chapter to view and manage its topics.
              </p>
            )}
          </div>
        </section>
      )}

      {!gradeId && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          {loading ? (
            <Loader2 className="mx-auto animate-spin text-blue-600" />
          ) : (
            <BookOpen className="mx-auto text-slate-400" size={36} />
          )}
          <h3 className="mt-4 font-semibold text-slate-800">
            Select an exam, curriculum and grade
          </h3>
          <p className="mt-2 text-sm text-slate-500">
            Your syllabus management workspace will appear here.
          </p>
        </div>
      )}

      {/* Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                Edit{" "}
                {editing.kind === "subjects"
                  ? "Subject"
                  : editing.kind === "chapters"
                    ? "Chapter"
                    : "Topic"}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg p-1.5 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={saveEditedItem} className="space-y-4">
              <label className="block text-xs font-semibold uppercase text-slate-600">
                Name *
                <input
                  required
                  className={inputClass}
                  value={editing.name ?? ""}
                  onChange={(e) =>
                    setEditing({ ...editing, name: e.target.value })
                  }
                />
              </label>

              {editing.kind === "subjects" ? (
                <label className="block text-xs font-semibold uppercase text-slate-600">
                  Code *
                  <input
                    required
                    className={inputClass}
                    value={editing.code ?? ""}
                    onChange={(e) =>
                      setEditing({ ...editing, code: e.target.value })
                    }
                  />
                </label>
              ) : (
                <label className="block text-xs font-semibold uppercase text-slate-600">
                  Description
                  <textarea
                    rows={3}
                    className={inputClass}
                    value={editing.description ?? ""}
                    onChange={(e) =>
                      setEditing({ ...editing, description: e.target.value })
                    }
                  />
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-xl border px-4 py-2 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white"
                >
                  {saving ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
