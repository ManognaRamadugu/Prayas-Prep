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

type AvailableTest = {
  id: string;
  name: string;
  description: string | null;
  test_type: string;
  duration_minutes: number;
  total_questions: number;
  total_marks: number;
  latestAttempt: {
    attemptId: string;
    status: string;
    percentage: number | null;
  } | null;
};

type StartedTest = {
  attempt: { id: string };
  test: { id: string; name: string; duration_minutes: number };
  questions: Array<{
    attemptQuestionId: string;
    questionOrder: number;
    questionText: string;
    questionType: string;
    marks: number;
    negativeMarks: number;
    options: Array<{ id: string; optionText: string; optionOrder: number }>;
  }>;
};

export default function MobileTestsScreen() {
  const router = useRouter();
  const [tests, setTests] = useState<AvailableTest[]>([]);
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<StartedTest | null>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<
    Record<string, { selectedOptionId?: string; answerText?: string }>
  >({});
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void apiFetch<AvailableTest[]>("/student/tests")
      .then((res) => setTests(Array.isArray(res) ? res : []))
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Unable to load tests.")
      )
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!session || secondsLeft === null) return;
    if (secondsLeft <= 0) {
      void submitTest();
      return;
    }
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => clearInterval(timer);
  }, [session, secondsLeft]);

  async function startTest(testId: string) {
    setBusy(true);
    setError(null);
    try {
      const started = await apiFetch<StartedTest>(
        `/student/tests/${testId}/start`,
        { method: "POST" }
      );
      setSession(started);
      setIndex(0);
      setAnswers({});
      setSecondsLeft((started.test.duration_minutes || 60) * 60);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to start test.");
    } finally {
      setBusy(false);
    }
  }

  async function saveAnswer(
    aqId: string,
    payload: { selectedOptionId?: string; answerText?: string }
  ) {
    if (!session) return;
    setAnswers((prev) => ({ ...prev, [aqId]: payload }));
    if (payload.selectedOptionId || payload.answerText?.trim()) {
      await apiFetch(`/practice-attempts/${session.attempt.id}/answer`, {
        method: "POST",
        body: JSON.stringify({ attemptQuestionId: aqId, ...payload }),
      }).catch(() => null);
    }
  }

  async function submitTest() {
    if (!session || busy) return;
    setBusy(true);
    try {
      await apiFetch(`/practice-attempts/${session.attempt.id}/submit`, {
        method: "POST",
      });
      const attemptId = session.attempt.id;
      setSession(null);
      router.replace(
        `/history-review?attemptId=${encodeURIComponent(attemptId)}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to submit test.");
      setBusy(false);
    }
  }

  const current = session?.questions[index] ?? null;

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Pressable style={styles.backButton} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={20} color={colors.textPrimary} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>ASSESSMENTS</Text>
            <Text style={styles.title}>
              {session ? session.test.name : "Mock & School Tests"}
            </Text>
          </View>
          {session && secondsLeft !== null ? (
            <View style={styles.timerBadge}>
              <Text style={styles.timerText}>
                {Math.floor(secondsLeft / 60)}:
                {String(secondsLeft % 60).padStart(2, "0")}
              </Text>
            </View>
          ) : null}
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {loading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
        ) : session && current ? (
          <View style={styles.card}>
            <Text style={styles.eyebrow}>
              QUESTION {index + 1} OF {session.questions.length}
            </Text>
            <Text style={styles.questionText}>{current.questionText}</Text>

            {current.questionType === "NUMERICAL" ? (
              <TextInput
                value={answers[current.attemptQuestionId]?.answerText ?? ""}
                onChangeText={(text) =>
                  void saveAnswer(current.attemptQuestionId, {
                    answerText: text,
                  })
                }
                placeholder="Enter numerical answer..."
                placeholderTextColor={colors.textTertiary}
                style={styles.input}
              />
            ) : (
              <View style={{ gap: spacing.sm }}>
                {current.options.map((opt, idx) => {
                  const picked =
                    answers[current.attemptQuestionId]?.selectedOptionId ===
                    opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() =>
                        void saveAnswer(current.attemptQuestionId, {
                          selectedOptionId: opt.id,
                        })
                      }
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

            <View style={styles.navRow}>
              <Pressable
                disabled={index === 0}
                onPress={() => setIndex((i) => i - 1)}
                style={[styles.navButton, index === 0 && { opacity: 0.4 }]}
              >
                <Text style={styles.navText}>Previous</Text>
              </Pressable>

              {index < session.questions.length - 1 ? (
                <Pressable
                  onPress={() => setIndex((i) => i + 1)}
                  style={styles.primaryButtonSmall}
                >
                  <Text style={styles.primaryButtonText}>Next</Text>
                </Pressable>
              ) : (
                <Pressable
                  disabled={busy}
                  onPress={() => void submitTest()}
                  style={[
                    styles.primaryButtonSmall,
                    { backgroundColor: colors.success },
                  ]}
                >
                  <Text style={styles.primaryButtonText}>
                    {busy ? "Submitting..." : "Submit Test"}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        ) : tests.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.emptyTitle}>No tests available yet</Text>
            <Text style={styles.emptyText}>
              Tests assigned by your school will appear here.
            </Text>
          </View>
        ) : (
          <View style={{ gap: spacing.md }}>
            {tests.map((test) => (
              <View key={test.id} style={styles.card}>
                <Text style={styles.eyebrow}>{test.test_type}</Text>
                <Text style={styles.cardTitle}>{test.name}</Text>
                <Text style={styles.meta}>
                  {test.total_questions} Questions · {test.total_marks} Marks ·{" "}
                  {test.duration_minutes} mins
                </Text>
                {test.latestAttempt?.status === "SUBMITTED" ? (
                  <Text style={styles.lastScore}>
                    Last Score: {test.latestAttempt.percentage ?? 0}%
                  </Text>
                ) : null}
                <Pressable
                  disabled={busy}
                  onPress={() => void startTest(test.id)}
                  style={styles.primaryButton}
                >
                  <Text style={styles.primaryButtonText}>
                    {test.latestAttempt?.status === "SUBMITTED"
                      ? "Retake Test"
                      : "Start Test"}
                  </Text>
                </Pressable>
              </View>
            ))}
          </View>
        )}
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
  eyebrow: { ...typography.micro, color: colors.primary, marginBottom: 4 },
  title: { ...typography.h1, color: colors.textPrimary },
  timerBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    backgroundColor: colors.primarySoft,
  },
  timerText: { ...typography.bodyStrong, color: colors.primary },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  cardTitle: { ...typography.h2, color: colors.textPrimary },
  meta: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  lastScore: {
    ...typography.caption,
    color: colors.success,
    marginTop: spacing.xs,
  },
  questionText: {
    ...typography.h2,
    color: colors.textPrimary,
    marginVertical: spacing.md,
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
  navRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: spacing.lg,
    gap: spacing.md,
  },
  navButton: {
    flex: 1,
    height: 46,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  navText: { ...typography.bodyStrong, color: colors.textPrimary },
  primaryButtonSmall: {
    flex: 1,
    height: 46,
    borderRadius: radii.md,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButton: {
    marginTop: spacing.md,
    height: 48,
    borderRadius: radii.md,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonText: { ...typography.bodyStrong, color: "#FFFFFF" },
  emptyTitle: {
    ...typography.h2,
    color: colors.textPrimary,
    textAlign: "center",
  },
  emptyText: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: "center",
    marginTop: spacing.xs,
  },
  errorBox: {
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.dangerSoft,
    marginBottom: spacing.md,
  },
  errorText: { ...typography.caption, color: colors.danger },
});
