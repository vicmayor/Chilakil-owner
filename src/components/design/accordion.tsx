"use client";

import { useState, type ReactNode } from "react";
import { StatPill } from "@/components/design/stat-pill";
import { dict, type Lang } from "@/lib/i18n";

export function Accordion({
  title,
  count,
  pending = 0,
  children,
  defaultOpen = false,
  lang = "es",
}: {
  title: string;
  count: number;
  pending?: number;
  children: ReactNode;
  defaultOpen?: boolean;
  lang?: Lang;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const t = dict(lang).ui;
  return (
    <section className="rounded-3xl border border-line bg-card">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <span className="min-w-0">
          <span className="block truncate text-base font-extrabold">{title}</span>
          <span className="text-xs font-semibold text-muted">
            {t.items(count)}
          </span>
        </span>
        {pending > 0 ? <StatPill tone="pending">{t.pending(pending)}</StatPill> : null}
      </button>
      {open ? <div className="border-t border-line px-4 py-3">{children}</div> : null}
    </section>
  );
}
