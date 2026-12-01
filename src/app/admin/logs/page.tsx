import { StaffFrame } from "@/components/staff-frame";
import { AdminActivityLogs } from "@/components/admin-activity-logs";

export default function AdminLogsPage() {
  return (
    <StaffFrame role="ADMIN">
      <AdminActivityLogs />
    </StaffFrame>
  );
}
