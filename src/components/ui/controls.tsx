"use client";

import { useLocale } from "@/components/locale-provider";
import { Toast } from "./toast";

import { useId, useState, type ButtonHTMLAttributes, type ComponentProps, type InputHTMLAttributes, type TextareaHTMLAttributes, type HTMLAttributes } from "react";
import * as Select from "@radix-ui/react-select";
import { CaretDownIcon, CaretUpIcon, CheckIcon, EyeIcon, EyeSlashIcon } from "@phosphor-icons/react";

export function Button({ className, type, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type={type} className={`button ${className ?? "primary-button"}`} {...props} />;
}

export function Input({ className, type, ...props }: ComponentProps<"input">) {
  return <input type={type} className={className ?? (type === "checkbox" || type === "radio" ? undefined : "text-field")} {...props} />;
}

export function Switch({ label, checked, onChange, disabled, stateLabels, showStateLabel = true, className = "" }: {
  label: string; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean; stateLabels?: { on: string; off: string }; showStateLabel?: boolean; className?: string;
}) {
  const { t } = useLocale();
  const onText = stateLabels ? stateLabels.on : "Aktif";
  const offText = stateLabels ? stateLabels.off : "Nonaktif";
  return <label className={`toggle-switch ${className}`.trim()}>
    <Input type="checkbox" role="switch" aria-label={t(label)} checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
    <span className="toggle-switch-track" aria-hidden="true" />
    {showStateLabel && <span className={`toggle-switch-state ${checked ? "active" : "inactive"}`} aria-hidden="true">{t(checked ? onText : offText)}</span>}
  </label>;
}

export function Textarea({ className = "text-field", ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={className} {...props} />;
}

export function PasswordInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const { t } = useLocale();
  const [visible, setVisible] = useState(false);
  return <div className="password-field"><Input {...props} type={visible ? "text" : "password"} /><Button type="button" className="icon-button password-reveal" aria-label={visible ? t("Sembunyikan kata sandi") : t("Tampilkan kata sandi")} aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? <EyeSlashIcon size={18} /> : <EyeIcon size={18} />}</Button></div>;
}

export type SelectOption = { value: string; label: string; disabled?: boolean };
type SelectionProps = { label: string; options: SelectOption[]; value?: string; defaultValue?: string; onChange?: (value: string) => void; name?: string; required?: boolean; disabled?: boolean; kind?: "dropdown" | "segments"; portal?: boolean; className?: string };

export function Selection({ label, options, value, defaultValue = "", onChange, name, required, disabled, kind, portal = true, className = "" }: SelectionProps) {
  const { t } = useLocale();
  const id = useId();
  const [internal, setInternal] = useState(defaultValue);
  const active = value ?? internal;
  const change = (next: string) => { setInternal(next); onChange?.(next); };
  const segmented = kind === "segments" || (!kind && options.length <= 4 && options.every((option) => option.label.length <= 24));
  if (segmented) return <fieldset className={`selection ${className}`} disabled={disabled}><legend>{t(label)}</legend><div className="segmented-control">{options.map((option) => <label className="segment-option" key={option.value}><Input type="radio" name={name ?? id} value={option.value} checked={active === option.value} onChange={() => change(option.value)} disabled={option.disabled} required={required} /><span>{option.label}</span></label>)}</div></fieldset>;
  const empty = options.find((option) => option.value === "");
  const encode = (option: string) => option === "" && empty && !empty.disabled ? "__empty__" : option;
  const content = <Select.Content className="select-content" position="popper" sideOffset={6}><Select.ScrollUpButton className="select-scroll"><CaretUpIcon size={14} /></Select.ScrollUpButton><Select.Viewport>{options.filter((option) => option.value || !option.disabled).map((option) => <Select.Item className="select-option" key={option.value} value={encode(option.value)} disabled={option.disabled}><Select.ItemText>{option.label}</Select.ItemText><Select.ItemIndicator><CheckIcon size={15} /></Select.ItemIndicator></Select.Item>)}</Select.Viewport><Select.ScrollDownButton className="select-scroll"><CaretDownIcon size={14} /></Select.ScrollDownButton></Select.Content>;
  return <div className={`selection ${className}`}><label htmlFor={id}>{t(label)}</label><Select.Root name={name} value={encode(active)} onValueChange={(next) => change(next === "__empty__" ? "" : next)} required={required} disabled={disabled}>
    <Select.Trigger id={id} className="select-trigger"><Select.Value placeholder={t(empty?.label ?? "Pilih opsi")} /><Select.Icon><CaretDownIcon size={16} /></Select.Icon></Select.Trigger>
    {portal ? <Select.Portal>{content}</Select.Portal> : content}
  </Select.Root></div>;
}

export function Panel({ className = "admin-panel", ...props }: HTMLAttributes<HTMLElement>) {
  return <section className={className} {...props} />;
}

export function Alert({ className = "inline-alert", role, toast = false, ...props }: HTMLAttributes<HTMLDivElement> & { toast?: boolean }) {
  if (toast) return <Toast>{props.children}</Toast>;
  return <div className={className} role={role ?? (className.includes("info") ? "status" : "alert")} {...props} />;
}

export function EmptyState({ className = "empty-state", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={className} {...props} />;
}

export { LoadingState } from "./loading-state";

function paginationItems(page: number, pageSize: number, hasNext: boolean, total?: number): Array<number | "ellipsis"> {
  if (total !== undefined) {
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    if (totalPages <= 5) return Array.from({ length: totalPages }, (_, index) => index + 1);
    if (page <= 3) return [1, 2, 3, "ellipsis", totalPages];
    if (page >= totalPages - 2) return [1, "ellipsis", totalPages - 2, totalPages - 1, totalPages];
    return [1, "ellipsis", page - 1, page, page + 1, "ellipsis", totalPages];
  }
  const lastVisible = hasNext ? page + 1 : page;
  if (lastVisible <= 4) {
    const items: Array<number | "ellipsis"> = Array.from({ length: lastVisible }, (_, index) => index + 1);
    if (hasNext) items.push("ellipsis");
    return items;
  }
  const items: Array<number | "ellipsis"> = [1, "ellipsis", page - 1, page];
  if (hasNext) items.push(page + 1, "ellipsis");
  return items;
}

export function Pagination({ page, pageSize, hasNext, onChange, disabled, total, label = "Navigasi halaman" }: { page: number; pageSize: number; onPageSizeChange?: (size: number) => void; hasNext: boolean; onChange: (page: number) => void; disabled?: boolean; total?: number; label?: string }) {
  const { t } = useLocale();
  const items = paginationItems(page, pageSize, hasNext, total);
  return (
    <nav className="pagination-panel" aria-label={t(label)}>
      <Button type="button" className="secondary-button pagination-prev" disabled={page === 1 || disabled} onClick={() => onChange(page - 1)}>
        {t("Kembali")}
      </Button>
      <div className="pagination-pages">
        {items.map((item, index) => item === "ellipsis" ? (
          <span key={`ellipsis-${index}`} className="pagination-ellipsis" aria-hidden="true">…</span>
        ) : (
          <Button
            key={item}
            type="button"
            className={item === page ? "primary-button pagination-page is-current" : "secondary-button pagination-page"}
            aria-current={item === page ? "page" : undefined}
            disabled={disabled}
            onClick={() => { if (item !== page) onChange(item); }}
          >
            {item}
          </Button>
        ))}
      </div>
      <Button type="button" className="secondary-button pagination-next" disabled={!hasNext || disabled} onClick={() => onChange(page + 1)}>
        {t("Berikutnya")}
      </Button>
    </nav>
  );
}