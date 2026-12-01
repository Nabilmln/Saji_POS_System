import { StaffFrame } from "@/components/staff-frame";
import { AdminMenuAccess } from "@/components/admin-menu-access";

export default function AdminAccessPage() {
  return (
    <StaffFrame role="ADMIN">
      <AdminMenuAccess />
    </StaffFrame>
  );
}
