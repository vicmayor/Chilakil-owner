"use client";

import { useActionState } from "react";
import { recordExpense } from "@/app/actions/accounting";
import { dict, type Lang } from "@/lib/i18n";
import type { LocationId } from "@/lib/location";

type AccountOption = { code: string; name: string };

export function AccountingEntryForm({
  lang,
  locationId,
  accounts,
  today,
}: {
  lang: Lang;
  locationId: LocationId | "choose";
  accounts: AccountOption[];
  today: string;
}) {
  const t = dict(lang).accounting;
  const [state, action, pending] = useActionState(submit, undefined);

  return (
    <form action={action} className="rounded-[22px] bg-card px-4 py-4">
      <input type="hidden" name="lang" value={lang} />
      <h2 className="text-base font-semibold">{t.entry}</h2>
      <p className="mt-1 text-[13px] text-muted">{t.posted}</p>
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
          {t.date}
          <input name="date" type="date" required defaultValue={today} className="mt-1 w-full rounded-[22px] border border-line bg-paper px-3" />
        </label>
        <label className="block text-sm">
          {t.vendor}
          <input name="vendor" className="mt-1 w-full rounded-[22px] border border-line bg-paper px-3" />
        </label>
        <label className="block text-sm">
          {t.amount}
          <input name="amount" inputMode="decimal" required className="tabular mt-1 w-full rounded-[22px] border border-line bg-paper px-3" />
        </label>
        <label className="block text-sm">
          {t.account}
          <select name="accountCode" required className="mt-1 w-full rounded-[22px] border border-line bg-paper px-3">
            {accounts.map((account) => (
              <option key={account.code} value={account.code}>
                {account.code} · {account.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          {t.paidFrom}
          <select name="paidFrom" required defaultValue="business" className="mt-1 w-full rounded-[22px] border border-line bg-paper px-3">
            <option value="business">{t.paidBusiness}</option>
            <option value="owner">{t.paidOwner}</option>
          </select>
          <span className="mt-1 block text-xs text-muted">{t.paidFromHint}</span>
        </label>
        <label className="block text-sm">
          {t.note}
          <input name="note" className="mt-1 w-full rounded-[22px] border border-line bg-paper px-3" />
        </label>
        <label className="block text-sm">
          {t.receipt}
          <input name="receipt" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="mt-1 w-full text-sm" />
          <span className="mt-1 block text-xs text-muted">{t.receiptHint}</span>
        </label>
      </div>
      {state?.error ? <p className="mt-3 rounded-[22px] bg-danger-soft px-3 py-2 text-sm text-danger">{state.error}</p> : null}
      {state?.ok ? <p className="mt-3 text-sm font-semibold text-sage">{t.saved}</p> : null}
      <button type="submit" disabled={pending} className="c2-tap mt-4 flex w-full items-center justify-center rounded-full bg-ink text-[15px] font-semibold text-chile disabled:opacity-60">
        {pending ? "…" : t.post}
      </button>
    </form>
  );
}

async function submit(_prev: { ok?: boolean; error?: string } | undefined, formData: FormData) {
  const lang = formData.get("lang") === "en" ? "en" : "es";
  const t = dict(lang).accounting;
  const result = await recordExpense(formData);
  if (!result.ok) {
    const known: Record<string, string> = {
      amount: t.errorAmount,
      date: t.errorDate,
      account: t.errorAccount,
      receipt: t.errorReceipt,
      paidFrom: t.errorPaidFrom,
      owner: t.ownerOnly,
      location: t.errorAccount,
    };
    return { error: known[result.error ?? ""] ?? t.errorAmount };
  }
  return { ok: true };
}
