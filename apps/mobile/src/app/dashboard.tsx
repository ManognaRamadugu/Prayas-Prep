import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";

import DashboardHeader from "../components/dashboard/DashboardHeader";
import DailyGoalCard from "../components/dashboard/DailyGoalCard";
import ContinueLearningCard from "../components/dashboard/ContinueLearningCard";
import PerformanceSnapshotCard from "../components/dashboard/PerformanceSnapshotCard";
import SubjectProgressSection from "../components/dashboard/SubjectProgressSection";
import QuickActionGrid from "../components/dashboard/QuickActionGrid";

import { colors } from "../constants/theme";
import { getDashboardData } from "../data/dashboardConfig";
import type { PreparationPath, SubjectProgress } from "../types/dashboard";

import { apiFetch } from "../../lib/api";
import { getTodayStudyMinutes } from "../../lib/study";

export default function DashboardScreen() {
  const router = useRouter();

  const [studentName, setStudentName] = useState("Student");
  const [preparationPath, setPreparationPath] =
    useState<PreparationPath>("JEE");
  const [learnerLabel, setLearnerLabel] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [todayStudyMinutes, setTodayStudyMinutes] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [livePerformance, setLivePerformance] = useState<{
    overallAccuracy: number;
    testsCompleted: number;
    weakestTopic: string;
    percentile: number;
  } | null>(null);
  const [liveSubjects, setLiveSubjects] = useState<SubjectProgress[] | null>(
    null
  );
  const [liveContinue, setLiveContinue] = useState<{
    subjectName: string;
    chapterName: string;
    topicName: string;
    progressPercent: number;
    estimatedMinutesLeft: number;
  } | null>(null);

  useEffect(() => {
    async function loadStudentData() {
      try {
        const [profileRes, perfRes, syllabusRes, notifRes, studyMinutes] =
          await Promise.all([
            apiFetch<any>("/student/profile").catch(() => null),
            apiFetch<any>("/student/performance").catch(() => null),
            apiFetch<any>("/student/syllabus").catch(() => null),
            apiFetch<any>("/notifications/mine?limit=1").catch(() => null),
            getTodayStudyMinutes().catch(() => 0),
          ]);

        setTodayStudyMinutes(studyMinutes);
        setUnreadNotifications(Number(notifRes?.unreadCount ?? 0));

        if (profileRes?.fullName) {
          setStudentName(profileRes.fullName);
        }
        if (profileRes?.profile?.preparation_path) {
          setPreparationPath(
            profileRes.profile.preparation_path as PreparationPath
          );
        }
        if (profileRes?.schoolStudent) {
          setLearnerLabel(
            `${profileRes.schoolStudent.class_name} (${profileRes.schoolStudent.section})`
          );
        } else if (profileRes) {
          setLearnerLabel("Individual Learner");
        }

        if (perfRes?.summary) {
          const weakest =
            perfRes.topicPerformance?.[0]?.topicName ?? "Keep practicing";
          setLivePerformance({
            overallAccuracy: perfRes.summary.overallAccuracy ?? 0,
            testsCompleted: perfRes.summary.submittedAttempts ?? 0,
            percentile: Math.round(perfRes.summary.averagePercentage ?? 0),
            weakestTopic: weakest,
          });
        }

        if (syllabusRes?.subjects?.length) {
          const mappedSubjects: SubjectProgress[] = syllabusRes.subjects.map(
            (sub: any, idx: number) => {
              const palette = [colors.primary, colors.success, colors.accent];
              return {
                id: sub.id,
                name: sub.name,
                icon:
                  sub.name.toLowerCase().includes("chem")
                    ? "flask-outline"
                    : sub.name.toLowerCase().includes("math")
                      ? "calculator-outline"
                      : sub.name.toLowerCase().includes("bio")
                        ? "leaf-outline"
                        : "planet-outline",
                progressPercent: Math.min(100, (sub.chapters?.length ?? 0) * 15),
                accuracyPercent: perfRes?.summary?.overallAccuracy ?? 0,
                color: palette[idx % palette.length],
              };
            }
          );
          setLiveSubjects(mappedSubjects);

          const firstSub = syllabusRes.subjects[0];
          const firstChap = firstSub?.chapters?.[0];
          const firstTopic = firstChap?.topics?.[0];
          if (firstSub && firstChap && firstTopic) {
            setLiveContinue({
              subjectName: firstSub.name,
              chapterName: firstChap.name,
              topicName: firstTopic.name,
              progressPercent: 0,
              estimatedMinutesLeft: 15,
            });
          }
        }
      } catch (error) {
        console.error("Error loading student dashboard data:", error);
      } finally {
        setLoading(false);
      }
    }

    void loadStudentData();
  }, []);

  const data = getDashboardData(studentName, preparationPath);

  const dailyGoal = {
    ...data.dailyGoal,
    completedMinutes: todayStudyMinutes,
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={["top"]}>
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Loading your dashboard...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <DashboardHeader
          studentName={data.studentName}
          examLabel={
            learnerLabel ? `${data.examLabel} · ${learnerLabel}` : data.examLabel
          }
          unreadNotifications={unreadNotifications}
          onPressNotifications={() => router.push("/notifications" as any)}
          onPressProfile={() => router.push("/profile" as any)}
        />

        <DailyGoalCard goal={dailyGoal} />

        <ContinueLearningCard
          item={liveContinue ?? data.continueLearning}
        />

        <PerformanceSnapshotCard
          performance={livePerformance ?? data.performance}
        />

        <SubjectProgressSection subjects={liveSubjects ?? data.subjects} />

        <QuickActionGrid
          actions={data.quickActions}
          onPressAction={(action) => {
            router.push(action.route as any);
          }}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingBottom: 48,
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: colors.background,
  },
  loadingText: {
    color: colors.textSecondary,
    fontSize: 16,
  },
});
