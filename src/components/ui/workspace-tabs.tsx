"use client";

import { useId, type KeyboardEvent, type ReactNode } from "react";
import { useLocale } from "@/components/locale-provider";

type Tab<T> = { value: T; label: string };

export function WorkspaceTabs<T extends string>({ label, tabs, value, onChange, children }: {
  label: string;
  tabs: readonly Tab<T>[];
  value: T;
  onChange: (value: T) => void;
  children: ReactNode;
}) {
  const { t } = useLocale();
  const id = useId();

  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    switch (event.key) {
      case "ArrowLeft": next = (index + tabs.length - 1) % tabs.length; break;
      case "ArrowRight": next = (index + 1) % tabs.length; break;
      case "Home": next = 0; break;
      case "End": next = tabs.length - 1; break;
      default: return;
    }
    event.preventDefault();
    const tab = tabs[next];
    document.getElementById(`${id}-${tab.value}`)?.focus();
    onChange(tab.value);
  }

  return <div className="workspace-tabs">
    <div className="workspace-tablist" role="tablist" aria-label={t(label)}>
      {tabs.map((tab, index) => <button key={tab.value} type="button" role="tab"
        id={`${id}-${tab.value}`} aria-controls={`${id}-${tab.value}-panel`}
        aria-selected={tab.value === value} tabIndex={tab.value === value ? 0 : -1}
        onClick={() => onChange(tab.value)} onKeyDown={(event) => move(event, index)}>
        {t(tab.label)}
      </button>)}
    </div>
    {tabs.map((tab) => <div key={tab.value} role="tabpanel" tabIndex={0}
      id={`${id}-${tab.value}-panel`} aria-labelledby={`${id}-${tab.value}`} hidden={tab.value !== value}>
      {tab.value === value && children}
    </div>)}
  </div>;
}
