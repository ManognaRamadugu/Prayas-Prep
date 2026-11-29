import StudentShell from "@/components/StudentShell";
import PortalProfilePage from "@/components/PortalProfilePage";

export default function StudentProfilePage() {
  return (
    <StudentShell>
      <PortalProfilePage roleLabel="STUDENT" />
    </StudentShell>
  );
}
