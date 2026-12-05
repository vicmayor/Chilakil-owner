"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { syncInventoryAction } from "@/app/actions/inventory";
import { dict, type Lang } from "@/lib/i18n";

export function SyncInventoryButton({ lang = "es" }: { lang?: Lang }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const t = dict(lang).inventory;

  function sync() {
    setMessage(null);
    start(async () => {
      const result = await syncInventoryAction();
      if (!result.connected) {
        setMessage(t.notConnected);
        router.refresh();
        return;
      }
      if (!result.ok) {
        setMessage(result.error === "Couldn't sync inventory." || !result.error ? t.syncFailed : result.error);
        router.refresh();
        return;
      }
      setMessage(t.synced);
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
        {pending ? t.syncing : t.sync}
      </button>
      {message ? <p role="status" className="text-xs text-panel-muted">{message}</p> : null}
    </div>
  );
}
