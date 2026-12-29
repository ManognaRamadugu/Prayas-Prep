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
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";

import { colors, radii, spacing, typography } from "../constants/theme";
import { apiFetch } from "../../lib/api";
import { supabase } from "../../lib/supabase";

type AccountResponse = {
  fullName: string;
  email: string | null;
  studentContext?: {
    studentProfile?: {
      preparation_path: string | null;
      grades?: { name: string } | null;
    } | null;
    schoolStudent?: {
      class_name: string;
      section: string;
      roll_number: string;
      schools?: { name: string; code: string } | null;
    } | null;
  } | null;
};

export default function MobileProfileScreen() {
  const router = useRouter();
  const [account, setAccount] = useState<AccountResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    void apiFetch<AccountResponse>("/account/me")
      .then(setAccount)
      .catch(() => null)
      .finally(() => setLoading(false));
  }, []);

  async function handleLogout() {
    try {
      setSigningOut(true);
      await supabase.auth.signOut();
      router.replace("/login");
    } catch {
      Alert.alert("Error", "Unable to sign out right now.");
    } finally {
      setSigningOut(false);
    }
  }

  const schoolStudent = account?.studentContext?.schoolStudent;
  const studentProfile = account?.studentContext?.studentProfile;

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Pressable style={styles.backButton} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={20} color={colors.textPrimary} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>ACCOUNT</Text>
            <Text style={styles.title}>Student Profile</Text>
          </View>
        </View>

        {loading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
        ) : (
          <View style={{ gap: spacing.lg }}>
            <View style={styles.card}>
              <Text style={styles.name}>{account?.fullName ?? "Student"}</Text>
              <Text style={styles.email}>
                {account?.email ?? "Prayas Prep Account"}
              </Text>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>
                  {schoolStudent
                    ? "School Student"
                    : "Individual Learner"}
                </Text>
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Study Setup</Text>
              <Row
                label="Target Exam"
                value={studentProfile?.preparation_path ?? "Not selected"}
              />
              <Row
                label="Class / Grade"
                value={studentProfile?.grades?.name ?? "Not selected"}
              />
              {schoolStudent ? (
                <>
                  <Row
                    label="School"
                    value={schoolStudent.schools?.name ?? "Linked School"}
                  />
                  <Row
                    label="Class & Section"
                    value={`${schoolStudent.class_name} (${schoolStudent.section})`}
                  />
                  <Row label="Roll No" value={schoolStudent.roll_number} />
                </>
              ) : null}

              <Pressable
                style={styles.secondaryBtn}
                onPress={() => router.push("/onboarding")}
              >
                <Ionicons
                  name="swap-horizontal-outline"
                  size={18}
                  color={colors.primary}
                />
                <Text style={styles.secondaryBtnText}>
                  Change Exam / Class
                </Text>
              </Pressable>
            </View>

            <Pressable
              style={[styles.logoutBtn, signingOut && { opacity: 0.6 }]}
              onPress={handleLogout}
              disabled={signingOut}
            >
              <Ionicons name="log-out-outline" size={18} color="#FFFFFF" />
              <Text style={styles.logoutText}>
                {signingOut ? "Signing out..." : "Sign Out"}
              </Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  container: { padding: spacing.xl, gap: spacing.lg, paddingBottom: 40 },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  eyebrow: { ...typography.micro, color: colors.primary },
  title: { ...typography.h1, color: colors.textPrimary },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    gap: spacing.md,
  },
  name: { ...typography.h1, color: colors.textPrimary },
  email: { ...typography.caption, color: colors.textSecondary },
  badge: {
    alignSelf: "flex-start",
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  badgeText: { ...typography.caption, color: colors.primary, fontWeight: "700" },
  sectionTitle: { ...typography.h2, color: colors.textPrimary },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 4,
  },
  rowLabel: { ...typography.caption, color: colors.textSecondary },
  rowValue: { ...typography.bodyStrong, color: colors.textPrimary },
  secondaryBtn: {
    marginTop: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceElevated,
    paddingVertical: spacing.md,
  },
  secondaryBtnText: { ...typography.bodyStrong, color: colors.primary },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.danger,
    paddingVertical: spacing.lg,
  },
  logoutText: { ...typography.bodyStrong, color: "#FFFFFF" },
});
