import { Suspense } from "react";
import { AdminActivityLogs } from "@/components/admin-activity-logs";

// The staff layout defers this segment until its client-side access check finishes.
export const instant = false;

export default function AdminLogsPage() {
  return <Suspense><AdminActivityLogs /></Suspense>;
}
