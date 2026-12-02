"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { syncEmployeeHoursAction } from "@/app/actions/employee-hours";
import { dict, type Lang } from "@/lib/i18n";

/** Pill button for the dark panel. Pulls hours from Chilakil Team (read-only). */
export function SyncHoursButton({ lang = "es" }: { lang?: Lang }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const t = dict(lang);

  function sync() {
    setMessage(null);
    start(async () => {
      const result = await syncEmployeeHoursAction();
      if (!result.connected) {
        setMessage(t.common.notConnected);
      } else if (!result.ok) {
        setMessage(result.error ?? t.team.syncFailed);
      } else {
        setMessage(t.team.synced);
      }
      router.refresh();
    });
  }

  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      <button
        type="button"
        onClick={sync}
        disabled={pending}
        className="c2-tap inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-panel-2 px-4 text-[13px] font-semibold text-white disabled:opacity-60"
      >
        <RefreshCw size={15} className={pending ? "animate-spin" : ""} aria-hidden />
        {pending ? t.team.syncing : t.team.sync}
      </button>
      {message ? (
        <p role="status" className="text-xs text-panel-muted">
          {message}
        </p>
      ) : null}
    </div>
  );
}
