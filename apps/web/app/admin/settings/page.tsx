import PortalSettingsPage from "@/components/PortalSettingsPage";
import SuperAdminSecurityCard from "@/components/SuperAdminSecurityCard";

export default function SuperAdminSettingsPage() {
  return (
    <>
      <PortalSettingsPage roleLabel="SUPER_ADMIN" />
      <SuperAdminSecurityCard />
    </>
  );
}
