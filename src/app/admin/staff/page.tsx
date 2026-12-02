import { Suspense } from "react";
import { TeamManagement } from "@/components/team-management";

// The staff layout defers this segment until its client-side access check finishes.
export const instant = false;

export default function StaffPage() {
  return <Suspense><TeamManagement /></Suspense>;
}
