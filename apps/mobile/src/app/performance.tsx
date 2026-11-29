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
import { apiFetch } from "../../lib/api";

type PerformanceResponse = {
  summary: {
    submittedAttempts: number;
    averagePercentage: number;
    overallAccuracy: number;
    todayStudyMinutes: number;
    totalStudyMinutes: number;
  };
  scoreTrend: Array<{
    attemptId: string;
    title: string;
    percentage: number;
  }>;
  topicPerformance: Array<{
    topicId: string;
    topicName: string;
    attempted: number;
    correct: number;
    accuracyPercent: number;
  }>;
};

export default function MobilePerformanceScreen() {
  const router = useRouter();
  const [data, setData] = useState<PerformanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void apiFetch<PerformanceResponse>("/student/performance")
      .then(setData)
      .catch((err) =>
        setError(
          err instanceof Error ? err.message : "Unable to load performance."
        )
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Pressable style={styles.backButton} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={20} color={colors.textPrimary} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>ANALYTICS</Text>
            <Text style={styles.title}>My Performance</Text>
          </View>
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {loading || !data ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
        ) : (
          <View style={{ gap: spacing.lg }}>
            <View style={styles.grid}>
              <StatBox
                label="Accuracy"
                value={`${data.summary.overallAccuracy}%`}
              />
              <StatBox
                label="Avg Score"
                value={`${data.summary.averagePercentage}%`}
              />
              <StatBox
                label="Sessions"
                value={String(data.summary.submittedAttempts)}
              />
              <StatBox
                label="Study Time"
                value={`${data.summary.totalStudyMinutes}m`}
              />
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Recent Score Trend</Text>
              {data.scoreTrend.length === 0 ? (
                <Text style={styles.emptyText}>
                  Complete a session to view score trends.
                </Text>
              ) : (
                <View style={{ gap: spacing.md, marginTop: spacing.md }}>
                  {data.scoreTrend.map((row) => (
                    <View key={row.attemptId}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.label}>{row.title}</Text>
                        <Text style={styles.pct}>{row.percentage}%</Text>
                      </View>
                      <View style={styles.track}>
                        <View
                          style={[
                            styles.fill,
                            {
                              width: `${Math.max(
                                0,
                                Math.min(100, row.percentage)
                              )}%`,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Topic Accuracy</Text>
              {data.topicPerformance.length === 0 ? (
                <Text style={styles.emptyText}>
                  No topic data recorded yet.
                </Text>
              ) : (
                <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
                  {data.topicPerformance.map((topic) => (
                    <View key={topic.topicId} style={styles.topicRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.label}>{topic.topicName}</Text>
                        <Text style={styles.meta}>
                          {topic.correct}/{topic.attempted} correct
                        </Text>
                      </View>
                      <Text style={styles.pct}>{topic.accuracyPercent}%</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statBox}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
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
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  statBox: {
    width: "47%",
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  statLabel: { ...typography.caption, color: colors.textSecondary },
  statValue: {
    ...typography.h1,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  cardTitle: { ...typography.h2, color: colors.textPrimary },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  label: { ...typography.bodyStrong, color: colors.textPrimary },
  pct: { ...typography.bodyStrong, color: colors.primary },
  meta: { ...typography.caption, color: colors.textSecondary },
  track: {
    height: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.backgroundElevated,
    overflow: "hidden",
  },
  fill: { height: "100%", backgroundColor: colors.primary },
  topicRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.backgroundElevated,
  },
  emptyText: {
    ...typography.body,
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },
  errorBox: {
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.dangerSoft,
    marginBottom: spacing.md,
  },
  errorText: { ...typography.caption, color: colors.danger },
});
