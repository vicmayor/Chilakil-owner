"use client";

import { useActionState } from "react";
import { addPayrollWorkerAction, recordCashWageAction } from "@/app/actions/accounting";
import { dict, type Lang } from "@/lib/i18n";
import type { LocationId } from "@/lib/location";

type WorkerOption = { id: string; name: string };

export function CashPayrollForms({
  lang,
  locationId,
  workers,
  today,
}: {
  lang: Lang;
  locationId: LocationId | "choose";
  workers: WorkerOption[];
  today: string;
}) {
  const t = dict(lang).accounting;
  const [added, add, adding] = useActionState(addWorker, undefined);
  const [paid, pay, paying] = useActionState(record, undefined);

  return (
    <>
      <form action={add} className="rounded-[22px] bg-card px-4 py-4">
        <input type="hidden" name="lang" value={lang} />
        <h2 className="text-base font-semibold">{t.addWorker}</h2>
        <label className="mt-3 block text-sm">
          {t.workerName}
          <input name="name" required maxLength={80} className="mt-1 w-full rounded-[22px] border border-line bg-paper px-3" />
        </label>
        {added?.error ? <p className="mt-3 rounded-[22px] bg-danger-soft px-3 py-2 text-sm text-danger">{added.error}</p> : null}
        {added?.ok ? <p className="mt-3 text-sm font-semibold text-sage">{t.saved}</p> : null}
        <button type="submit" disabled={adding} className="c2-tap mt-4 flex w-full items-center justify-center rounded-full bg-ink text-[15px] font-semibold text-chile disabled:opacity-60">
          {adding ? "…" : t.addWorker}
        </button>
      </form>

      <form action={pay} className="rounded-[22px] bg-card px-4 py-4">
        <input type="hidden" name="lang" value={lang} />
        <h2 className="text-base font-semibold">{t.recordCash}</h2>
        <p className="mt-1 text-[13px] text-muted">{t.cashPosted}</p>
        <div className="mt-3 grid gap-3">
          {locationId === "choose" ? (
            <label className="block text-sm">
              {t.location}
              <select name="locationId" required className="mt-1 w-full rounded-[22px] border border-line bg-paper px-3">
                <option value="glendale">Glendale</option>
                <option value="avondale">Avondale</option>
              </select>
            </label>
          ) : (
            <input type="hidden" name="locationId" value={locationId} />
          )}
          <label className="block text-sm">
            {t.workerName}
            <select name="workerId" required className="mt-1 w-full rounded-[22px] border border-line bg-paper px-3" defaultValue="">
              <option value="" disabled>
                {t.workerName}
              </option>
              {workers.map((worker) => (
                <option key={worker.id} value={worker.id}>
                  {worker.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            {t.date}
            <input name="date" type="date" required defaultValue={today} className="mt-1 w-full rounded-[22px] border border-line bg-paper px-3" />
          </label>
          <label className="block text-sm">
            {t.payWeek}
            <input name="periodDate" type="date" required defaultValue={today} className="mt-1 w-full rounded-[22px] border border-line bg-paper px-3" />
            <span className="mt-1 block text-xs text-muted">{t.periodHint}</span>
          </label>
          <label className="block text-sm">
            {t.amount}
            <input name="amount" inputMode="decimal" required className="tabular mt-1 w-full rounded-[22px] border border-line bg-paper px-3" />
          </label>
          <label className="block text-sm">
            {t.paidFrom}
            <select name="paidFrom" required defaultValue="owner" className="mt-1 w-full rounded-[22px] border border-line bg-paper px-3">
              <option value="owner">{t.paidOwner}</option>
              <option value="business">{t.paidBusiness}</option>
            </select>
            <span className="mt-1 block text-xs text-muted">{t.paidFromHint}</span>
          </label>
          <label className="block text-sm">
            {t.note}
            <input name="note" maxLength={240} className="mt-1 w-full rounded-[22px] border border-line bg-paper px-3" />
          </label>
          <label className="block text-sm">
            {t.receipt}
            <input name="receipt" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="mt-1 w-full text-sm" />
            <span className="mt-1 block text-xs text-muted">{t.receiptHint}</span>
          </label>
        </div>
        {paid?.error ? <p className="mt-3 rounded-[22px] bg-danger-soft px-3 py-2 text-sm text-danger">{paid.error}</p> : null}
        {paid?.ok ? <p className="mt-3 text-sm font-semibold text-sage">{t.saved}</p> : null}
        <button type="submit" disabled={paying || workers.length === 0} className="c2-tap mt-4 flex w-full items-center justify-center rounded-full bg-ink text-[15px] font-semibold text-chile disabled:opacity-60">
          {paying ? "…" : t.cashPost}
        </button>
      </form>
    </>
  );
}

async function addWorker(_prev: { ok?: boolean; error?: string } | undefined, formData: FormData) {
  const lang = formData.get("lang") === "en" ? "en" : "es";
  const t = dict(lang).accounting;
  const result = await addPayrollWorkerAction(formData);
  if (!result.ok) return { error: result.error === "owner" ? t.ownerOnly : t.errorName };
  return { ok: true };
}

async function record(_prev: { ok?: boolean; error?: string } | undefined, formData: FormData) {
  const lang = formData.get("lang") === "en" ? "en" : "es";
  const t = dict(lang).accounting;
  const result = await recordCashWageAction(formData);
  if (!result.ok) {
    const known: Record<string, string> = {
      worker: t.errorWorker,
      date: t.errorDate,
      period: t.errorPeriod,
      amount: t.errorAmount,
      note: t.errorNote,
      paidFrom: t.errorPaidFrom,
      receipt: t.errorReceipt,
      location: t.errorWorker,
      owner: t.ownerOnly,
    };
    return { error: known[result.error ?? ""] ?? t.errorAmount };
  }
  return { ok: true };
}
