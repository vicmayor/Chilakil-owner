"use client";

import { useActionState } from "react";
import { dict, type Lang } from "@/lib/i18n";
import type { LocationId } from "@/lib/location";

export function BankSyncForm({
  label,
  action,
}: {
  label: string;
  action: () => Promise<{ ok: boolean; error?: string; upserted?: number }>;
}) {
  const [state, run, pending] = useActionState(async () => action(), undefined);
  return (
    <form action={run}>
      <button type="submit" disabled={pending} className="c2-tap flex w-full items-center justify-center rounded-full bg-ink text-[15px] font-semibold text-chile disabled:opacity-60">
        {pending ? "…" : label}
      </button>
      {state && !state.ok ? <p className="mt-2 text-sm text-danger">{state.error}</p> : null}
      {state?.ok ? <p className="mt-2 text-sm font-semibold">{state.upserted ?? 0}</p> : null}
    </form>
  );
}

export function ImportCsvForm({
  lang,
  month,
  locationId,
  action,
}: {
  lang: Lang;
  month: string;
  locationId: LocationId | "choose";
  action: (formData: FormData) => Promise<{ ok: boolean; error?: string; added?: number; skipped?: number }>;
}) {
  const t = dict(lang).accounting;
  const [state, run, pending] = useActionState(async (_prev: { ok?: boolean; error?: string; added?: number; skipped?: number } | undefined, formData: FormData) => {
    const result = await action(formData);
    if (!result.ok) return { error: result.error === "columns" ? t.bankColumns : result.error === "empty" ? t.empty : t.errorDate };
    return { ok: true, added: result.added, skipped: result.skipped };
  }, undefined);
  return (
    <form action={run} className="rounded-[22px] bg-card px-4 py-4 text-sm">
      <h2 className="text-base font-semibold">{t.bankUpload}</h2>
      <input type="hidden" name="month" value={month} />
      {locationId === "choose" ? (
        <label className="mt-3 block">
          {t.location}
          <select name="locationId" required className="mt-1 w-full rounded-full border border-line bg-paper px-3">
            <option value="glendale">Glendale</option>
            <option value="avondale">Avondale</option>
          </select>
        </label>
      ) : (
        <input type="hidden" name="locationId" value={locationId} />
      )}
      <label className="mt-3 block">
        CSV
        <input name="file" type="file" accept=".csv,text/csv" required className="mt-1 w-full text-sm" />
      </label>
      {state?.error ? <p className="mt-2 text-sm text-danger">{state.error}</p> : null}
      {state?.ok ? <p className="mt-2 text-sm font-semibold">{t.bankAdded} {state.added} · {t.bankSkipped} {state.skipped}</p> : null}
      <button type="submit" disabled={pending} className="c2-tap mt-3 flex w-full items-center justify-center rounded-full bg-ink text-sm font-semibold text-chile disabled:opacity-60">
        {pending ? "…" : t.bankUpload}
      </button>
    </form>
  );
}
