"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { setLanguage } from "@/app/actions/language";
import { refreshInstalledApp } from "@/lib/refresh-app";
import { dict, type Lang } from "@/lib/i18n";

/** Español / English switch. Saved in a cookie for a year. */
export function LanguageSwitch({ lang }: { lang: Lang }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [shown, setShown] = useState<Lang>(lang);
  const t = dict(lang).more;
  const options: Array<{ id: Lang; label: string }> = [
    { id: "es", label: "Español" },
    { id: "en", label: "English" },
  ];

  return (
    <div className="flex min-h-16 items-center justify-between gap-3 rounded-[22px] bg-card px-4">
      <span className="text-[15px] font-medium">{t.language}</span>
      <div role="group" aria-label={t.language} aria-busy={pending} className="relative grid grid-cols-2 rounded-full bg-paper p-[3px]">
        <span
          aria-hidden
          className="c2-slide absolute bottom-[3px] left-[3px] top-[3px] rounded-full bg-ink"
          style={{ width: "calc((100% - 6px) / 2)", transform: `translateX(${shown === "es" ? 0 : 100}%)` }}
        />
        {options.map((option) => {
          const on = option.id === shown;
          return (
            <button
              key={option.id}
              type="button"
              lang={option.id}
              aria-pressed={on}
              onClick={() => {
                if (on) return;
                setShown(option.id);
                start(async () => {
                  await setLanguage(option.id);
                  router.refresh();
                });
              }}
              className={`relative z-10 min-h-10 rounded-full px-4 text-sm transition-colors duration-300 ${
                on ? "font-semibold text-chile" : "font-medium text-muted"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Reloads the installed PWA with fresh files (moved here from the old bottom bar). */
export function RefreshAppButton({ lang }: { lang: Lang }) {
  const [refreshing, setRefreshing] = useState(false);
  const t = dict(lang).more;

  async function onRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await refreshInstalledApp();
    } catch {
      window.location.reload();
    }
  }

  return (
    <button
      type="button"
      onClick={onRefresh}
      disabled={refreshing}
      aria-busy={refreshing}
      className="c2-tap flex min-h-16 w-full items-center gap-3 rounded-[22px] bg-card px-4 text-left"
    >
      <span className="grid h-11 w-11 place-items-center rounded-full bg-paper">
        <RefreshCw size={20} className={refreshing ? "animate-spin" : ""} aria-hidden />
      </span>
      <span className="text-[15px] font-medium">{refreshing ? t.refreshing : t.refresh}</span>
    </button>
  );
}
