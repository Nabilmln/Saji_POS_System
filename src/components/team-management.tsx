"use client";

import { useSearchParams } from "next/navigation";
import { AdminMenuAccess } from "@/components/admin-menu-access";
import { StaffManager } from "@/components/admin-staff-manager";
import { WorkspaceTabs } from "@/components/ui/workspace-tabs";

const tabs = [
  { value: "users", label: "Pengguna" },
  { value: "access", label: "Akses Menu" },
] as const;

export function TeamManagement() {
  const params = useSearchParams();
  const active = params.get("tab") === "access" ? "access" : "users";
  return <WorkspaceTabs label="Manajemen Pengguna" tabs={tabs} value={active} onChange={(next) => {
    if (next === active) return;
    const url = new URL(window.location.href);
    if (next === "access") url.searchParams.set("tab", next);
    else url.searchParams.delete("tab");
    window.history.pushState(null, "", url);
  }}>
    {active === "users" ? <StaffManager /> : <AdminMenuAccess />}
  </WorkspaceTabs>;
}
