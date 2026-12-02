"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setLocationScope } from "@/app/actions/location";
import { dict, type Lang } from "@/lib/i18n";
import type { LocationScope } from "@/lib/location";

const ORDER: LocationScope[] = ["glendale", "avondale", "all"];

/**
 * Glendale / Avondale / Todos pill with a sliding yellow indicator.
 * Only "Todos" combines the two stores, and that view is labeled Combinado.
 */
export function LocationSegmented({ value, lang = "es" }: { value: LocationScope; lang?: Lang }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [shown, setShown] = useState<LocationScope>(value);
  const [synced, setSynced] = useState<LocationScope>(value);
  if (synced !== value) {
    setSynced(value);
    setShown(value);
  }
  const t = dict(lang).scope;
  const index = ORDER.indexOf(shown);

  function select(scope: LocationScope) {
    if (scope === shown) return;
    setShown(scope);
    start(async () => {
      await setLocationScope(scope);
      router.refresh();
    });
  }

  return (
    <div
      role="group"
      aria-label={t.label}
      aria-busy={pending}
      className="relative grid grid-cols-3 rounded-full bg-panel-2 p-[3px]"
    >
      <span
        aria-hidden
        className="c2-slide absolute bottom-[3px] left-[3px] top-[3px] rounded-full bg-chile"
        style={{ width: "calc((100% - 6px) / 3)", transform: `translateX(${index * 100}%)` }}
      />
      {ORDER.map((scope) => {
        const active = scope === shown;
        return (
          <button
            key={scope}
            type="button"
            aria-pressed={active}
            onClick={() => select(scope)}
            className={`relative z-10 min-h-11 rounded-full text-sm transition-colors duration-300 ${
              active ? "font-semibold text-ink" : "font-medium text-panel-text"
            }`}
          >
            {t[scope]}
          </button>
        );
      })}
    </div>
  );
}
