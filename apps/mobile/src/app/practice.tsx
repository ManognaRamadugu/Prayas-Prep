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
import { startStudySession, finishStudySession } from "../../lib/study";

type Topic = { id: string; name: string; question_count: number };
type Chapter = { id: string; name: string; topics: Topic[] };
type Subject = { id: string; name: string; chapters: Chapter[] };

type PracticeQuestion = {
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

export default function PracticeScreen() {
  const router = useRouter();

  const [mode, setMode] = useState<"TOPIC" | "CHAPTER" | "SUBJECT" | "MIX">(
    "TOPIC"
  );
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState("");
  const [selectedChapterId, setSelectedChapterId] = useState("");
  const [selectedTopicId, setSelectedTopicId] = useState("");
  const [loadingSyllabus, setLoadingSyllabus] = useState(true);

  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [studySession, setStudySession] = useState<{
    id: string;
    started_at: string;
  } | null>(null);
  const [questions, setQuestions] = useState<PracticeQuestion[]>([]);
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
    void apiFetch<{ subjects: Subject[] }>("/student/syllabus")
      .then((res) => {
        const list = res.subjects ?? [];
        setSubjects(list);
        if (list[0]) {
          setSelectedSubjectId(list[0].id);
          if (list[0].chapters?.[0]) {
            setSelectedChapterId(list[0].chapters[0].id);
            if (list[0].chapters[0].topics?.[0]) {
              setSelectedTopicId(list[0].chapters[0].topics[0].id);
            }
          }
        }
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Unable to load syllabus.")
      )
      .finally(() => setLoadingSyllabus(false));
  }, []);

  const currentSubject = subjects.find((s) => s.id === selectedSubjectId);
  const chapters = currentSubject?.chapters ?? [];
  const currentChapter = chapters.find((c) => c.id === selectedChapterId);
  const topics = currentChapter?.topics ?? [];
  const currentQuestion = questions[index] ?? null;

  async function startPractice() {
    setBusy(true);
    setError(null);
    setSummary(null);
    setFeedback(null);
    setSelectedOptionId("");
    setAnswerText("");
    setShowHint(false);
    setIndex(0);

    try {
      const payload: Record<string, unknown> = { limit: 15 };
      if (mode === "TOPIC") payload.topicId = selectedTopicId;
      else if (mode === "CHAPTER") payload.chapterId = selectedChapterId;
      else if (mode === "SUBJECT") payload.subjectId = selectedSubjectId;
      else payload.autoMix = true;

      const [started, session] = await Promise.all([
        apiFetch<{
          attempt: { id: string };
          questions: PracticeQuestion[];
        }>("/practice-attempts/start", {
          method: "POST",
          body: JSON.stringify(payload),
        }),
        startStudySession("practice").catch(() => null),
      ]);

      setAttemptId(started.attempt.id);
      setQuestions(started.questions ?? []);
      if (session) setStudySession(session);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to start practice."
      );
    } finally {
      setBusy(false);
    }
  }

  async function checkAnswer() {
    if (!attemptId || !currentQuestion) return;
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
          attemptQuestionId: currentQuestion.attemptQuestionId,
          ...(currentQuestion.questionType === "NUMERICAL"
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

  async function finishPractice() {
    if (!attemptId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<typeof summary>(
        `/practice-attempts/${attemptId}/submit`,
        { method: "POST" }
      );
      if (studySession) {
        await finishStudySession(
          studySession.id,
          studySession.started_at
        ).catch(() => null);
        setStudySession(null);
      }
      setSummary(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to submit practice."
      );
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
      void finishPractice();
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Pressable style={styles.backButton} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={20} color={colors.textPrimary} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>SELF-PACED PRACTICE</Text>
            <Text style={styles.title}>Topic Practice</Text>
          </View>
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {loadingSyllabus ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
        ) : !attemptId ? (
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>PRACTICE SCOPE</Text>
            <View style={[styles.chipRow, { flexWrap: "wrap", marginBottom: spacing.md }]}>
              {(
                [
                  { id: "TOPIC", label: "Topic" },
                  { id: "CHAPTER", label: "Chapter" },
                  { id: "SUBJECT", label: "Subject" },
                  { id: "MIX", label: "Grade Mix" },
                ] as const
              ).map((item) => {
                const active = mode === item.id;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => setMode(item.id)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text
                      style={[styles.chipText, active && styles.chipTextActive]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {mode !== "MIX" ? (
              <>
                <Text style={styles.sectionLabel}>1. SUBJECT</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ marginBottom: spacing.md }}
                >
                  <View style={styles.chipRow}>
                    {subjects.map((sub) => {
                      const active = sub.id === selectedSubjectId;
                      return (
                        <Pressable
                          key={sub.id}
                          onPress={() => {
                            setSelectedSubjectId(sub.id);
                            const ch = sub.chapters?.[0];
                            setSelectedChapterId(ch?.id ?? "");
                            setSelectedTopicId(ch?.topics?.[0]?.id ?? "");
                          }}
                          style={[styles.chip, active && styles.chipActive]}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              active && styles.chipTextActive,
                            ]}
                          >
                            {sub.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </ScrollView>
              </>
            ) : null}

            {mode === "CHAPTER" || mode === "TOPIC" ? (
              <>
                <Text style={styles.sectionLabel}>2. CHAPTER</Text>
                <View style={styles.listGroup}>
                  {chapters.map((ch) => {
                    const active = ch.id === selectedChapterId;
                    return (
                      <Pressable
                        key={ch.id}
                        onPress={() => {
                          setSelectedChapterId(ch.id);
                          setSelectedTopicId(ch.topics?.[0]?.id ?? "");
                        }}
                        style={[styles.rowItem, active && styles.rowItemActive]}
                      >
                        <Text style={styles.rowTitle}>{ch.name}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : null}

            {mode === "TOPIC" ? (
              <>
                <Text style={[styles.sectionLabel, { marginTop: spacing.md }]}>
                  3. TOPIC
                </Text>
                <View style={styles.listGroup}>
                  {topics.map((t) => {
                    const active = t.id === selectedTopicId;
                    return (
                      <Pressable
                        key={t.id}
                        onPress={() => setSelectedTopicId(t.id)}
                        style={[styles.rowItem, active && styles.rowItemActive]}
                      >
                        <Text style={styles.rowTitle}>{t.name}</Text>
                        <Text style={styles.rowMeta}>
                          {t.question_count} Qs
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : null}

            <Pressable
              disabled={
                busy ||
                (mode === "TOPIC" && !selectedTopicId) ||
                (mode === "CHAPTER" && !selectedChapterId) ||
                (mode === "SUBJECT" && !selectedSubjectId)
              }
              onPress={() => void startPractice()}
              style={[styles.primaryButton, busy && { opacity: 0.5 }]}
            >
              <Ionicons name="play" size={18} color="#FFF" />
              <Text style={styles.primaryButtonText}>
                {busy ? "Generating..." : "Generate & Start Practice"}
              </Text>
            </Pressable>
          </View>
        ) : summary ? (
          <View style={styles.card}>
            <Text style={styles.title}>Session Complete</Text>
            <Text style={styles.subtitle}>
              Score: {summary.total_score} · Accuracy: {summary.percentage}%
            </Text>
            <Text style={styles.metaLine}>
              Correct: {summary.correct_answers} · Wrong:{" "}
              {summary.incorrect_answers} · Skipped: {summary.skipped_questions}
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
              <Text style={styles.secondaryButtonText}>Practice Another Topic</Text>
            </Pressable>
          </View>
        ) : currentQuestion ? (
          <View style={styles.card}>
            <View style={styles.questionHeaderRow}>
              <Text style={styles.eyebrow}>
                QUESTION {index + 1} OF {questions.length} ·{" "}
                {currentQuestion.difficulty}
              </Text>
              {(currentQuestion.pyqYear ||
                currentQuestion.sourceType === "PREVIOUS_YEAR") && (
                <View style={styles.pyqBadge}>
                  <Text style={styles.pyqBadgeText}>
                    {currentQuestion.pyqExam || "PYQ"}
                    {currentQuestion.pyqYear
                      ? ` · ${currentQuestion.pyqYear}`
                      : ""}
                  </Text>
                </View>
              )}
            </View>
            <Text style={styles.questionText}>
              {currentQuestion.questionText}
            </Text>

            {currentQuestion.questionType === "NUMERICAL" ? (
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
                {currentQuestion.options.map((opt, idx) => {
                  const picked = selectedOptionId === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      disabled={Boolean(feedback)}
                      onPress={() => setSelectedOptionId(opt.id)}
                      style={[
                        styles.optionButton,
                        picked && styles.optionActive,
                      ]}
                    >
                      <Text style={styles.optionText}>
                        {String.fromCharCode(65 + idx)}. {opt.optionText}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {currentQuestion.hint ? (
              <Pressable
                onPress={() => setShowHint((v) => !v)}
                style={{ marginTop: spacing.md }}
              >
                <Text style={styles.hintToggle}>
                  {showHint ? "Hide Hint" : "Show Hint"}
                </Text>
                {showHint ? (
                  <Text style={styles.hintBody}>{currentQuestion.hint}</Text>
                ) : null}
              </Pressable>
            ) : null}

            {feedback ? (
              <View
                style={[
                  styles.feedbackBox,
                  {
                    borderColor: feedback.isCorrect
                      ? colors.success
                      : colors.danger,
                  },
                ]}
              >
                <Text style={styles.feedbackTitle}>
                  {feedback.isCorrect ? "Correct!" : "Incorrect"} (
                  {feedback.marksAwarded} marks)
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
                  (currentQuestion.questionType === "NUMERICAL"
                    ? !answerText.trim()
                    : !selectedOptionId)
                }
                onPress={() => void checkAnswer()}
                style={[styles.primaryButton, busy && { opacity: 0.5 }]}
              >
                <Text style={styles.primaryButtonText}>Check Answer</Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={nextQuestion}
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>
                  {index < questions.length - 1 ? "Next Question" : "Finish & Submit"}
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
  container: { padding: spacing.lg, paddingBottom: 48 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  eyebrow: {
    ...typography.micro,
    color: colors.primary,
    marginBottom: 4,
  },
  questionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  pyqBadge: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  pyqBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.primary,
  },
  title: { ...typography.h1, color: colors.textPrimary },
  subtitle: {
    ...typography.bodyStrong,
    color: colors.primary,
    marginTop: spacing.sm,
  },
  metaLine: {
    ...typography.body,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  sectionLabel: {
    ...typography.micro,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  chipRow: { flexDirection: "row", gap: spacing.sm },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceElevated,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: { ...typography.caption, color: colors.textSecondary },
  chipTextActive: { color: "#FFFFFF", fontWeight: "700" },
  listGroup: { gap: spacing.sm },
  rowItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.backgroundElevated,
  },
  rowItemActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  rowTitle: { ...typography.bodyStrong, color: colors.textPrimary, flex: 1 },
  rowMeta: { ...typography.caption, color: colors.textSecondary },
  questionText: {
    ...typography.h2,
    color: colors.textPrimary,
    marginVertical: spacing.md,
    lineHeight: 26,
  },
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
  optionActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  optionText: { ...typography.body, color: colors.textPrimary },
  hintToggle: { ...typography.caption, color: colors.warning },
  hintBody: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  feedbackBox: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    backgroundColor: colors.backgroundElevated,
  },
  feedbackTitle: { ...typography.bodyStrong, color: colors.textPrimary },
  feedbackDesc: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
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
  errorBox: {
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.dangerSoft,
    marginBottom: spacing.md,
  },
  errorText: { ...typography.caption, color: colors.danger },
});
