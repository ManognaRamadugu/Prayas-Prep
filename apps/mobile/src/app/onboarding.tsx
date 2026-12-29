
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { apiFetch } from "../../lib/api";

const examMeta: Record<
  string,
  { title: string; subtitle: string; icon: "rocket-outline" | "medical-outline" | "school-outline" | "book-outline" }
> = {
  JEE: {
    title: "JEE",
    subtitle: "Engineering Entrance",
    icon: "rocket-outline",
  },
  NEET: {
    title: "NEET",
    subtitle: "Medical Entrance",
    icon: "medical-outline",
  },
  EAMCET: {
    title: "EAMCET",
    subtitle: "Engineering Entrance",
    icon: "school-outline",
  },
  FOUNDATION: {
    title: "IIT Foundation",
    subtitle: "Classes 6–12",
    icon: "book-outline",
  },
};

type Exam = {
  id: string;
  name: string;
  code: string;
  description: string | null;
};

type Grade = {
  id: string;
  name: string;
  sequence: number;
};

type StudentProfileApiResponse = {
  allowedExams: Exam[];
  grades: Grade[];
  profile: {
    preparation_path: string | null;
    grade_id: string | null;
  };
};

export default function OnboardingScreen() {
  const [selectedExam, setSelectedExam] = useState<string | null>(null);
  const [selectedGrade, setSelectedGrade] = useState<Grade | null>(null);
  const [exams, setExams] = useState<Exam[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [loadingGrades, setLoadingGrades] = useState(true);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function loadSetup() {
      try {
        await apiFetch("/student/ensure-b2c-role", { method: "POST" }).catch(
          () => null
        );
        const res = await apiFetch<StudentProfileApiResponse>("/student/profile");
        const allowed = res.allowedExams ?? [];
        const gradeList = res.grades ?? [];
        setExams(allowed);
        setGrades(gradeList);

        if (res.profile?.preparation_path) {
          setSelectedExam(res.profile.preparation_path);
        } else if (allowed.length === 1) {
          setSelectedExam(allowed[0].code);
        }

        if (res.profile?.grade_id) {
          const matchedGrade = gradeList.find((g) => g.id === res.profile.grade_id);
          if (matchedGrade) setSelectedGrade(matchedGrade);
        }
      } catch (error) {
        console.error("Onboarding load error:", error);
        Alert.alert(
          "Unable to load setup",
          error instanceof Error ? error.message : "Please try again."
        );
      } finally {
        setLoadingGrades(false);
      }
    }

    void loadSetup();
  }, []);

  const availableGrades = grades.filter((grade) => {
    if (selectedExam === "FOUNDATION") {
      return grade.sequence >= 6 && grade.sequence <= 12;
    }

    return grade.sequence === 11 || grade.sequence === 12;
  });

  function handleExamSelection(exam: string) {
    setSelectedExam(exam);
    setSelectedGrade(null);
  }

  async function handleContinue() {
    if (!selectedExam || !selectedGrade) {
      Alert.alert("Selection required", "Choose your exam and class.");
      return;
    }

    try {
      setLoading(true);

      await apiFetch("/student/onboarding", {
        method: "PATCH",
        body: JSON.stringify({
          preparation_path: selectedExam,
          grade_id: selectedGrade.id,
        }),
      });

      router.replace("/dashboard");
    } catch (error) {
      console.error("Onboarding save error:", error);
      Alert.alert(
        "Couldn't save your selection",
        error instanceof Error ? error.message : "Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <LinearGradient
      colors={["#07111F", "#0B1830", "#101B35"]}
      style={styles.container}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.brandContainer}>
          <View style={styles.logo}>
            <Text style={styles.logoText}>P</Text>
          </View>
          <Text style={styles.brand}>PRAYAS PREP</Text>
        </View>

        <View style={styles.headingContainer}>
          <View style={styles.stepBadge}>
            <Text style={styles.stepText}>PERSONALIZE YOUR LEARNING</Text>
          </View>

          <Text style={styles.title}>
            Let's personalize{"\n"}your preparation.
          </Text>

          <Text style={styles.subtitle}>
            Choose your preparation path and current class to get the right
            syllabus and practice questions.
          </Text>
        </View>

        <View style={styles.optionsContainer}>
          <Text style={styles.sectionLabel}>1. CHOOSE YOUR PREPARATION PATH</Text>

          {loadingGrades ? (
            <ActivityIndicator color="#4F8CFF" />
          ) : exams.map((exam) => {
            const code = exam.code.toUpperCase();
            const meta = examMeta[code] ?? {
              title: exam.name,
              subtitle: exam.description || exam.code,
              icon: "book-outline" as const,
            };
            const isSelected = selectedExam === exam.code;

            return (
              <Pressable
                key={exam.id}
                onPress={() => handleExamSelection(exam.code)}
                style={[
                  styles.option,
                  isSelected && styles.selectedOption,
                ]}
              >
                <View
                  style={[
                    styles.optionIcon,
                    isSelected && styles.selectedOptionIcon,
                  ]}
                >
                  <Ionicons
                    name={meta.icon}
                    size={23}
                    color={isSelected ? "#FFFFFF" : "#8B98AD"}
                  />
                </View>

                <View style={styles.optionTextContainer}>
                  <Text style={styles.optionTitle}>{meta.title}</Text>
                  <Text style={styles.optionSubtitle}>{meta.subtitle}</Text>
                </View>

                <View
                  style={[
                    styles.radio,
                    isSelected && styles.selectedRadio,
                  ]}
                >
                  {isSelected && <View style={styles.radioDot} />}
                </View>
              </Pressable>
            );
          })}
        </View>

        {selectedExam && (
          <View style={styles.gradeContainer}>
            <Text style={styles.sectionLabel}>2. SELECT YOUR CLASS</Text>

            {loadingGrades ? (
              <ActivityIndicator color="#4F8CFF" />
            ) : availableGrades.length === 0 ? (
              <Text style={styles.emptyText}>
                No classes available. Please try again later.
              </Text>
            ) : (
              <View style={styles.gradeGrid}>
                {availableGrades.map((grade) => {
                  const isSelected = selectedGrade?.id === grade.id;

                  return (
                    <Pressable
                      key={grade.id}
                      onPress={() => setSelectedGrade(grade)}
                      style={[
                        styles.gradeOption,
                        isSelected && styles.selectedGrade,
                      ]}
                    >
                      <Text
                        style={[
                          styles.gradeText,
                          isSelected && styles.selectedGradeText,
                        ]}
                      >
                        {grade.name}
                      </Text>

                      {isSelected && (
                        <Ionicons
                          name="checkmark-circle"
                          size={19}
                          color="#FFFFFF"
                        />
                      )}
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        )}

        <View style={styles.bottomContainer}>
          <Pressable
            onPress={handleContinue}
            disabled={!selectedExam || !selectedGrade || loading || loadingGrades}
            style={({ pressed }) => [
              styles.continueButton,
              (!selectedExam || !selectedGrade || loading || loadingGrades) &&
                styles.disabledButton,
              pressed && styles.buttonPressed,
            ]}
          >
            <LinearGradient
              colors={["#4F8CFF", "#6C5CE7"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.continueGradient}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Text style={styles.continueText}>Continue</Text>
                  <Ionicons
                    name="arrow-forward"
                    size={20}
                    color="#FFFFFF"
                  />
                </>
              )}
            </LinearGradient>
          </Pressable>

          <Text style={styles.footerText}>
            Your learning experience will be personalized to your selection.
          </Text>
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 25,
    paddingTop: 60,
    paddingBottom: 30,
  },
  brandContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  logo: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
  },
  logoText: {
    fontSize: 25,
    fontWeight: "800",
    color: "#111827",
  },
  brand: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: 2,
  },
  headingContainer: {
    marginTop: 35,
  },
  stepBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: "rgba(79,140,255,0.12)",
    borderWidth: 1,
    borderColor: "rgba(79,140,255,0.25)",
    marginBottom: 14,
  },
  stepText: {
    color: "#7EA7FF",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
  },
  title: {
    color: "#FFFFFF",
    fontSize: 32,
    fontWeight: "800",
    lineHeight: 39,
    letterSpacing: -0.8,
  },
  subtitle: {
    color: "#9AA7BA",
    fontSize: 14,
    lineHeight: 22,
    marginTop: 12,
  },
  optionsContainer: {
    marginTop: 30,
  },
  sectionLabel: {
    color: "#7F8CA1",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.3,
    marginBottom: 12,
  },
  option: {
    minHeight: 76,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.10)",
    backgroundColor: "rgba(255,255,255,0.055)",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 15,
    marginBottom: 11,
  },
  selectedOption: {
    borderColor: "#4F8CFF",
    backgroundColor: "rgba(79,140,255,0.11)",
  },
  optionIcon: {
    width: 45,
    height: 45,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.07)",
    justifyContent: "center",
    alignItems: "center",
  },
  selectedOptionIcon: {
    backgroundColor: "#4F8CFF",
  },
  optionTextContainer: {
    flex: 1,
    marginLeft: 13,
  },
  optionTitle: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "800",
  },
  optionSubtitle: {
    color: "#8794A8",
    fontSize: 12,
    marginTop: 3,
  },
  radio: {
    width: 21,
    height: 21,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: "#68758A",
    justifyContent: "center",
    alignItems: "center",
  },
  selectedRadio: {
    borderColor: "#4F8CFF",
  },
  radioDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: "#4F8CFF",
  },
  gradeContainer: {
    marginTop: 22,
  },
  gradeGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  gradeOption: {
    minWidth: "30%",
    flexGrow: 1,
    minHeight: 52,
    paddingHorizontal: 12,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    backgroundColor: "rgba(255,255,255,0.055)",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 7,
  },
  selectedGrade: {
    borderColor: "#4F8CFF",
    backgroundColor: "rgba(79,140,255,0.2)",
  },
  gradeText: {
    color: "#AAB6C9",
    fontSize: 14,
    fontWeight: "700",
  },
  selectedGradeText: {
    color: "#FFFFFF",
  },
  emptyText: {
    color: "#AAB6C9",
    fontSize: 13,
  },
  bottomContainer: {
    marginTop: 30,
  },
  continueButton: {
    borderRadius: 16,
    overflow: "hidden",
  },
  continueGradient: {
    height: 58,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 10,
  },
  continueText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
  },
  disabledButton: {
    opacity: 0.4,
  },
  buttonPressed: {
    opacity: 0.8,
  },
  footerText: {
    color: "#68758A",
    fontSize: 11,
    textAlign: "center",
    marginTop: 12,
  },
});
