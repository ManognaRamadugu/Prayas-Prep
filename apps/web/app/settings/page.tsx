import StudentShell from "@/components/StudentShell";
import PortalSettingsPage from "@/components/PortalSettingsPage";

export default function StudentSettingsPage() {
  return (
    <StudentShell>
      <PortalSettingsPage roleLabel="STUDENT" />
    </StudentShell>
  );
}
