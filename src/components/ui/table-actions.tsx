"use client";

import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from "react";
import Link from "next/link";
import { useLocale } from "@/components/locale-provider";
import { Button } from "./controls";

const actions = {
  edit: { label: "Edit" },
  access: { label: "Akses" },
  attendance: { label: "Absensi" },
  rename: { label: "Ubah nama" },
  renumber: { label: "Ubah nomor" },
  password: { label: "Atur kata sandi" },
  activate: { label: "Aktifkan" },
  deactivate: { label: "Nonaktifkan" },
  delete: { label: "Hapus" },
  confirm: { label: "Konfirmasi" },
  detail: { label: "Detail" },
  checkIn: { label: "Check-in" },
  cancel: { label: "Batalkan reservasi" },
  table: { label: "Lihat meja" },
  receipt: { label: "Lihat struk" },
};

type ActionProps = { action: keyof typeof actions } & (
  | ({ href: string } & Omit<ComponentProps<typeof Link>, "href" | "children" | "className" | "title" | "aria-label">)
  | ({ href?: never } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "className" | "title" | "aria-label">)
);

export function TableAction({ action, ...props }: ActionProps) {
  const { t } = useLocale();
  const { label } = actions[action];
  const text = t(label);
  const shared = { className: "table-action", "data-action": action, title: text, "aria-label": text, children: text };
  if (props.href !== undefined) return <Link {...props} {...shared} />;
  return <Button type="button" {...props} {...shared} />;
}

export function TableActions({ children }: { children: ReactNode }) {
  const { t } = useLocale();
  return children ? <div className="table-actions" role="group" aria-label={t("Tindakan")}>{children}</div> : null;
}
