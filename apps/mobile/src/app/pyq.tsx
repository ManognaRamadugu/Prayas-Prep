import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";

import { colors, radii, spacing, typography } from "../constants/theme";
import { apiFetch } from "../../lib/api";

type PyqCatalog = {
  hasFullAccess: boolean;
  exam: { id: string; name: string; code: string } | null;
  totalPyqs: number;
  years: Array<{
    year: number;
    questionCount: number;
    papers: Array<{
      pyqExam: string;
      pyqPaper: string | null;
      questionCount: number;
    }>;
  }>;
  subjects: Array<{
    id: string;
    name: string;
    code: string;
    pyqCount: number;
    chapters: Array<{
      id: string;
      name: string;
      pyqCount: number;
      topics: Array<{
        id: string;
        name: string;
        pyqCount: number;
        years: number[];
      }>;
    }>;
  }>;
};

type PyqQuestion = {
  attemptQuestionId: string;
  questionId: string;
  questionOrder: number;
  questionText: string;
  questionType: string;
  difficulty: string;
  sourceType?: string | null;
  pyqYear?: number | null;
  pyqExam?: string | null;
  pyqPaper?: string | null;
  marks: number;
  negativeMarks: number;
  hint: string | null;
  options: Array<{ id: string; optionText: string; optionOrder: number }>;
};

export default function PyqScreen() {
  const router = useRouter();

  const [catalog, setCatalog] = useState<PyqCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"YEAR" | "SUBJECT">("YEAR");

  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [scopeMode, setScopeMode] = useState<"TOPIC" | "CHAPTER" | "SUBJECT">("TOPIC");
  const [subjectId, setSubjectId] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [topicId, setTopicId] = useState("");

  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [sessionTitle, setSessionTitle] = useState("");
  const [questions, setQuestions] = useState<PyqQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState("");
  const [answerText, setAnswerText] = useState("");
  const [showHint, setShowHint] = useState(false);
  const [feedback, setFeedback] = useState<{
    isCorrect: boolean;
    marksAwarded: number;
    explanation: string | null;
  } | null>(null);
  const [summary, setSummary] = useState<{
    correct_answers: number;
    incorrect_answers: number;
    skipped_questions: number;
    total_score: number;
    percentage: number;
  } | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void apiFetch<PyqCatalog>("/student/pyqs/catalog")
      .then((res) => {
        setCatalog(res);
        if (res.years?.length > 0) setSelectedYear(res.years[0].year);
        if (res.subjects?.length > 0) {
          setSubjectId(res.subjects[0].id);
          if (res.subjects[0].chapters?.[0]) {
            setChapterId(res.subjects[0].chapters[0].id);
            if (res.subjects[0].chapters[0].topics?.[0]) {
              setTopicId(res.subjects[0].chapters[0].topics[0].id);
            }
          }
        }
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Unable to load PYQs.")
      )
      .finally(() => setLoading(false));
  }, []);

  const currentSubject = catalog?.subjects.find((s) => s.id === subjectId) ?? null;
  const chapters = currentSubject?.chapters ?? [];
  const currentChapter = chapters.find((c) => c.id === chapterId) ?? null;
  const topics = currentChapter?.topics ?? [];
  const current = questions[index] ?? null;

  async function startSession() {
    setBusy(true);
    setError(null);
    setSummary(null);
    setFeedback(null);
    setSelectedOptionId("");
    setAnswerText("");
    setShowHint(false);
    setIndex(0);

    try {
      const payload: Record<string, unknown> = {
        pyqOnly: true,
        limit: 20,
      };
      if (tab === "YEAR") {
        if (selectedYear != null) payload.pyqYear = selectedYear;
        payload.autoMix = true;
      } else {
        if (scopeMode === "TOPIC") payload.topicId = topicId;
        else if (scopeMode === "CHAPTER") payload.chapterId = chapterId;
        else payload.subjectId = subjectId;
      }

      const res = await apiFetch<{
        attempt: { id: string };
        topic: { name: string };
        questions: PyqQuestion[];
      }>("/practice-attempts/start", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setAttemptId(res.attempt.id);
      setSessionTitle(res.topic?.name ?? "Previous Year Questions");
      setQuestions(res.questions ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to start PYQ session.");
    } finally {
      setBusy(false);
    }
  }

  async function submitAnswer() {
    if (!attemptId || !current) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{
        isCorrect: boolean;
        marksAwarded: number;
        explanation: string | null;
      }>(`/practice-attempts/${attemptId}/answer`, {
        method: "POST",
        body: JSON.stringify({
          attemptQuestionId: current.attemptQuestionId,
          ...(current.questionType === "NUMERICAL"
            ? { answerText: answerText.trim() }
            : { selectedOptionId }),
        }),
      });
      setFeedback(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to check answer.");
    } finally {
      setBusy(false);
    }
  }

  async function finishSession() {
    if (!attemptId) return;
    setBusy(true);
    try {
      const res = await apiFetch<typeof summary>(
        `/practice-attempts/${attemptId}/submit`,
        { method: "POST" }
      );
      setSummary(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to submit.");
    } finally {
      setBusy(false);
    }
  }

  function nextQuestion() {
    if (index < questions.length - 1) {
      setIndex((i) => i + 1);
      setSelectedOptionId("");
      setAnswerText("");
      setFeedback(null);
      setShowHint(false);
    } else {
      void finishSession();
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable onPress={() => router.back()} style={styles.backRow}>
          <Ionicons name="arrow-back" size={18} color={colors.textSecondary} />
          <Text style={styles.backText}>Back</Text>
        </Pressable>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {loading ? (
          <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
        ) : !attemptId ? (
          <View style={styles.card}>
            <Text style={styles.title}>Previous Year Questions</Text>
            <Text style={styles.subtitle}>
              {catalog?.exam?.name ?? "Exam"} · {catalog?.totalPyqs ?? 0} published PYQs
            </Text>

            <View style={styles.segmentRow}>
              {(["YEAR", "SUBJECT"] as const).map((t) => (
                <Pressable
                  key={t}
                  onPress={() => setTab(t)}
                  style={[styles.segmentBtn, tab === t && styles.segmentActive]}
                >
                  <Text style={[styles.segmentText, tab === t && styles.segmentTextActive]}>
                    {t === "YEAR" ? "By Year / Paper" : "By Subject → Topic"}
                  </Text>
                </Pressable>
              ))}
            </View>

            {catalog?.totalPyqs === 0 ? (
              <Text style={[styles.subtitle, { marginTop: spacing.lg }]}>
                No published previous year papers yet for {catalog?.exam?.name ?? "your exam"}.
              </Text>
            ) : tab === "YEAR" ? (
              <View style={styles.listGroup}>
                {(catalog?.years ?? []).map((y) => {
                  const active = selectedYear === y.year;
                  return (
                    <Pressable
                      key={y.year}
                      onPress={() => setSelectedYear(y.year)}
                      style={[styles.rowItem, active && styles.rowItemActive]}
                    >
                      <Text style={styles.rowTitle}>{y.year} Papers</Text>
                      <Text style={styles.rowMeta}>{y.questionCount} Qs</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <>
                <View style={styles.segmentRow}>
                  {(["TOPIC", "CHAPTER", "SUBJECT"] as const).map((m) => (
                    <Pressable
                      key={m}
                      onPress={() => setScopeMode(m)}
                      style={[styles.segmentBtn, scopeMode === m && styles.segmentActive]}
                    >
                      <Text
                        style={[
                          styles.segmentText,
                          scopeMode === m && styles.segmentTextActive,
                        ]}
                      >
                        {m}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Text style={styles.sectionLabel}>1. SUBJECT</Text>
                <View style={styles.listGroup}>
                  {(catalog?.subjects ?? []).map((s) => (
                    <Pressable
                      key={s.id}
                      onPress={() => {
                        setSubjectId(s.id);
                        const ch = s.chapters?.[0];
                        setChapterId(ch?.id ?? "");
                        setTopicId(ch?.topics?.[0]?.id ?? "");
                      }}
                      style={[styles.rowItem, s.id === subjectId && styles.rowItemActive]}
                    >
                      <Text style={styles.rowTitle}>{s.name}</Text>
                      <Text style={styles.rowMeta}>{s.pyqCount} Qs</Text>
                    </Pressable>
                  ))}
                </View>

                {scopeMode !== "SUBJECT" && (
                  <>
                    <Text style={[styles.sectionLabel, { marginTop: spacing.md }]}>
                      2. CHAPTER
                    </Text>
                    <View style={styles.listGroup}>
                      {chapters.map((c) => (
                        <Pressable
                          key={c.id}
                          onPress={() => {
                            setChapterId(c.id);
                            setTopicId(c.topics?.[0]?.id ?? "");
                          }}
                          style={[styles.rowItem, c.id === chapterId && styles.rowItemActive]}
                        >
                          <Text style={styles.rowTitle}>{c.name}</Text>
                          <Text style={styles.rowMeta}>{c.pyqCount} Qs</Text>
                        </Pressable>
                      ))}
                    </View>
                  </>
                )}

                {scopeMode === "TOPIC" && (
                  <>
                    <Text style={[styles.sectionLabel, { marginTop: spacing.md }]}>
                      3. TOPIC
                    </Text>
                    <View style={styles.listGroup}>
                      {topics.map((t) => (
                        <Pressable
                          key={t.id}
                          onPress={() => setTopicId(t.id)}
                          style={[styles.rowItem, t.id === topicId && styles.rowItemActive]}
                        >
                          <Text style={styles.rowTitle}>{t.name}</Text>
                          <Text style={styles.rowMeta}>{t.pyqCount} Qs</Text>
                        </Pressable>
                      ))}
                    </View>
                  </>
                )}
              </>
            )}

            {catalog && catalog.totalPyqs > 0 && (
              <Pressable
                disabled={busy}
                onPress={() => void startSession()}
                style={[styles.primaryButton, busy && { opacity: 0.5 }]}
              >
                <Ionicons name="play" size={18} color="#FFF" />
                <Text style={styles.primaryButtonText}>
                  {busy ? "Loading..." : "Start PYQ Practice"}
                </Text>
              </Pressable>
            )}
          </View>
        ) : summary ? (
          <View style={styles.card}>
            <Text style={styles.title}>PYQ Practice Complete</Text>
            <Text style={styles.subtitle}>
              {sessionTitle} · Score: {summary.total_score} ({summary.percentage}%)
            </Text>
            <Pressable
              onPress={() =>
                router.push(
                  `/history-review?attemptId=${encodeURIComponent(attemptId)}`
                )
              }
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>Review Solutions</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setAttemptId(null);
                setSummary(null);
                setQuestions([]);
              }}
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryButtonText}>Practice Another Paper</Text>
            </Pressable>
          </View>
        ) : current ? (
          <View style={styles.card}>
            <View style={styles.topRow}>
              <Text style={styles.eyebrow}>
                Q{index + 1} / {questions.length} · {current.difficulty}
              </Text>
              {(current.pyqYear || current.sourceType === "PREVIOUS_YEAR") && (
                <View style={styles.pyqBadge}>
                  <Text style={styles.pyqBadgeText}>
                    {current.pyqExam || catalog?.exam?.name || "PYQ"}
                    {current.pyqYear ? ` · ${current.pyqYear}` : ""}
                  </Text>
                </View>
              )}
            </View>

            <Text style={styles.questionText}>{current.questionText}</Text>

            {current.questionType === "NUMERICAL" ? (
              <TextInput
                editable={!feedback}
                value={answerText}
                onChangeText={setAnswerText}
                placeholder="Enter numerical answer..."
                placeholderTextColor={colors.textTertiary}
                style={styles.input}
              />
            ) : (
              <View style={styles.listGroup}>
                {current.options.map((opt, idx) => {
                  const picked = selectedOptionId === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      disabled={Boolean(feedback)}
                      onPress={() => setSelectedOptionId(opt.id)}
                      style={[styles.optionButton, picked && styles.optionActive]}
                    >
                      <Text style={styles.optionText}>
                        {String.fromCharCode(65 + idx)}. {opt.optionText}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {current.hint ? (
              <Pressable onPress={() => setShowHint((v) => !v)} style={{ marginTop: spacing.md }}>
                <Text style={styles.hintToggle}>{showHint ? "Hide Hint" : "Show Hint"}</Text>
                {showHint ? <Text style={styles.hintBody}>{current.hint}</Text> : null}
              </Pressable>
            ) : null}

            {feedback ? (
              <View
                style={[
                  styles.feedbackBox,
                  { borderColor: feedback.isCorrect ? colors.success : colors.danger },
                ]}
              >
                <Text style={styles.feedbackTitle}>
                  {feedback.isCorrect ? "Correct!" : "Incorrect"} ({feedback.marksAwarded} marks)
                </Text>
                {feedback.explanation ? (
                  <Text style={styles.feedbackDesc}>{feedback.explanation}</Text>
                ) : null}
              </View>
            ) : null}

            {!feedback ? (
              <Pressable
                disabled={
                  busy ||
                  (current.questionType === "NUMERICAL"
                    ? !answerText.trim()
                    : !selectedOptionId)
                }
                onPress={() => void submitAnswer()}
                style={[styles.primaryButton, busy && { opacity: 0.5 }]}
              >
                <Text style={styles.primaryButtonText}>Check Answer</Text>
              </Pressable>
            ) : (
              <Pressable onPress={nextQuestion} style={styles.primaryButton}>
                <Text style={styles.primaryButtonText}>
                  {index < questions.length - 1 ? "Next Question" : "Finish PYQ Session"}
                </Text>
              </Pressable>
            )}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: 48 },
  backRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: spacing.md },
  backText: { ...typography.body, color: colors.textSecondary },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  title: { ...typography.h2, color: colors.textPrimary },
  subtitle: { ...typography.body, color: colors.textSecondary, marginTop: 4 },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  eyebrow: { ...typography.caption, color: colors.primary, fontWeight: "700" },
  pyqBadge: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  pyqBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.primary,
  },
  sectionLabel: { ...typography.caption, color: colors.textTertiary, fontWeight: "700", marginTop: 8 },
  segmentRow: { flexDirection: "row", gap: spacing.sm, marginVertical: spacing.md },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: "center",
  },
  segmentActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  segmentText: { ...typography.caption, color: colors.textSecondary, fontWeight: "700" },
  segmentTextActive: { color: colors.primary },
  listGroup: { gap: spacing.sm, marginTop: spacing.xs },
  rowItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.backgroundElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowItemActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  rowTitle: { ...typography.body, color: colors.textPrimary, flex: 1 },
  rowMeta: { ...typography.caption, color: colors.textSecondary },
  questionText: { ...typography.h2, color: colors.textPrimary, marginVertical: spacing.md, lineHeight: 26 },
  input: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    padding: spacing.md,
    color: colors.textPrimary,
    backgroundColor: colors.backgroundElevated,
  },
  optionButton: {
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.backgroundElevated,
  },
  optionActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  optionText: { ...typography.body, color: colors.textPrimary },
  hintToggle: { ...typography.caption, color: colors.warning },
  hintBody: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.xs },
  feedbackBox: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    backgroundColor: colors.backgroundElevated,
  },
  feedbackTitle: { ...typography.bodyStrong, color: colors.textPrimary },
  feedbackDesc: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.xs },
  primaryButton: {
    marginTop: spacing.lg,
    height: 50,
    borderRadius: radii.md,
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  primaryButtonText: { ...typography.bodyStrong, color: "#FFFFFF" },
  secondaryButton: {
    marginTop: spacing.sm,
    height: 46,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryButtonText: { ...typography.bodyStrong, color: colors.textPrimary },
  errorBox: { padding: spacing.md, borderRadius: radii.md, backgroundColor: colors.dangerSoft, marginBottom: spacing.md },
  errorText: { ...typography.caption, color: colors.danger },
});
