import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";

import { colors, radii, spacing, typography } from "../constants/theme";
import { getPracticeHistory, getHistoricalPracticeReview } from "../../lib/attempt";

type MistakeItem = {
  attemptId: string;
  sessionName: string;
  questionText: string;
  selectedAnswer: string | null;
  correctAnswer: string | null;
  explanation: string | null;
};

export default function MistakeReviewScreen() {
  const router = useRouter();
  const [mistakes, setMistakes] = useState<MistakeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadMistakes() {
      try {
        const history = await getPracticeHistory();
        const recent = history.slice(0, 5);
        const reviews = await Promise.all(
          recent.map(async (h) => ({
            attemptId: h.attemptId,
            sessionName: h.testName,
            items: await getHistoricalPracticeReview(h.attemptId).catch(
              () => []
            ),
          }))
        );

        const collected: MistakeItem[] = [];
        for (const rev of reviews) {
          for (const item of rev.items) {
            if (item.isCorrect === false) {
              collected.push({
                attemptId: rev.attemptId,
                sessionName: rev.sessionName,
                questionText: item.questionText,
                selectedAnswer: item.selectedOptionText,
                correctAnswer: item.correctOptionText,
                explanation: item.explanation,
              });
            }
          }
        }
        setMistakes(collected);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Unable to load review notes."
        );
      } finally {
        setLoading(false);
      }
    }

    void loadMistakes();
  }, []);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Pressable style={styles.backButton} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={20} color={colors.textPrimary} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>CONCEPT REVIEW</Text>
            <Text style={styles.title}>Mistakes &amp; Solutions</Text>
          </View>
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {loading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
        ) : mistakes.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.emptyTitle}>No incorrect answers to review</Text>
            <Text style={styles.emptyText}>
              Incorrect questions from your recent practice and test attempts
              will appear here with explanations.
            </Text>
          </View>
        ) : (
          <View style={{ gap: spacing.md }}>
            {mistakes.map((m, idx) => (
              <View key={`${m.attemptId}-${idx}`} style={styles.card}>
                <Text style={styles.eyebrow}>{m.sessionName}</Text>
                <Text style={styles.question}>{m.questionText}</Text>
                <Text style={styles.wrong}>
                  Your answer: {m.selectedAnswer || "—"}
                </Text>
                <Text style={styles.correct}>
                  Correct answer: {m.correctAnswer || "—"}
                </Text>
                {m.explanation ? (
                  <Text style={styles.explanation}>{m.explanation}</Text>
                ) : null}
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
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  question: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  wrong: { ...typography.caption, color: colors.danger, marginBottom: 2 },
  correct: { ...typography.caption, color: colors.success, marginBottom: 6 },
  explanation: {
    ...typography.caption,
    color: colors.textSecondary,
    lineHeight: 19,
  },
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
