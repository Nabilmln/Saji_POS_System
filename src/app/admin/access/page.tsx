import { Suspense } from "react";
import { UserMenuAccessMatrix } from "@/components/user-menu-access-matrix";

// The staff layout defers this segment until its client-side access check finishes.
export const instant = false;

export default function AdminAccessPage() {
  return <Suspense><UserMenuAccessMatrix /></Suspense>;
}
