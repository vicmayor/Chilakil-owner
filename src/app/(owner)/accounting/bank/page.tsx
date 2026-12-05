import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { getLocationScope } from "@/lib/scope";
import { getLang } from "@/lib/lang";
import { dict } from "@/lib/i18n";
import { phoenixToday } from "@/lib/dates";
import { moneyExact } from "@/lib/format";
import { isCombinedScope, LOCATIONS, type LocationId } from "@/lib/location";
import { listAccounts } from "@/lib/accounting-store";
import { loadBankPage } from "@/lib/bank-store";
import { addRuleAction, confirmTxnAction, importCsvAction, saveBalanceAction, saveColumnsAction, syncPayoutsAction } from "@/app/actions/bank";
import { PageHeader } from "@/components/design/page-header";
import { Body, EmptyCard, Footnote, SectionTitle, WhiteCard } from "@/components/design/c2";
import { BankSyncForm, ImportCsvForm } from "@/components/bank-forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: dict(await getLang()).accounting.bankTitle };
}

export default async function BankPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const session = await requireSession();
  const lang = await getLang();
  const t = dict(lang).accounting;
  const scope = await getLocationScope();
  if (session.role !== "owner") {
    return (
      <>
        <PageHeader title={t.bankTitle} scope={scope} />
        <Body>
          <EmptyCard title={t.ownerOnly} />
        </Body>
      </>
    );
  }
  const params = await searchParams;
  const today = phoenixToday();
  const month = /^\d{4}-\d{2}$/.test(params.month ?? "") ? params.month! : today.slice(0, 7);
  const [bank, accounts] = await Promise.all([loadBankPage(scope, month), listAccounts()]);
  const accountOptions = accounts.map((account) => ({ code: account.code, name: lang === "en" ? account.nameEn : account.nameEs }));

  return (
    <>
      <PageHeader title={t.bankTitle} subtitle={month} scope={scope}>
        <div className="flex justify-between text-sm text-panel-muted">
          <Link href={`/accounting/bank?month=${shiftMonth(month, -1)}`} className="min-h-0">{t.previous}</Link>
          <span className="tabular text-white">{month}</span>
          <Link href={`/accounting/bank?month=${shiftMonth(month, 1)}`} className="min-h-0">{t.next}</Link>
        </div>
      </PageHeader>
      <Body>
        <p className="px-1 text-sm leading-5 text-muted">{t.bankIntro}</p>
        {bank.missing.length > 0 ? <Footnote>{t.bankMissing}</Footnote> : null}
        <BankSyncForm label={t.bankSync} action={syncPayoutsAction} />

        <SectionTitle>{t.bankStatus}</SectionTitle>
        {bank.status.map((place) => (
          <WhiteCard key={place.locationId} className="px-4 py-3">
            <p className="text-sm font-semibold">{LOCATIONS[place.locationId].shortName}</p>
            <p className="mt-1 text-xs text-muted">
              {place.months
                .filter((item) => item.month === month || item.imported || item.pending > 0)
                .map((item) => `${item.month} ${item.imported ? t.bankImported : t.bankNotImported}${item.pending ? ` · ${item.pending} ${t.bankPending}` : ""}`)
                .join(" · ") || t.bankNotImported}
            </p>
          </WhiteCard>
        ))}

        <SectionTitle>{t.bankGap}</SectionTitle>
        {bank.gap.map((row) => (
          <WhiteCard key={row.locationId} className="px-4 py-3 text-sm">
            <p className="font-semibold">{LOCATIONS[row.locationId].shortName}</p>
            <p className="mt-1 flex justify-between"><span>{t.bankDeposits}</span><span className="tabular">{moneyExact(row.deposits)}</span></p>
            <p className="mt-1 flex justify-between"><span>{t.incomeTotal}</span><span className="tabular">{moneyExact(row.expected)}</span></p>
            <p className="mt-1 flex justify-between font-semibold"><span>{t.bankDifference}</span><span className="tabular">{moneyExact(row.gap)}</span></p>
          </WhiteCard>
        ))}
        <Footnote>{t.bankGapNote}</Footnote>
        {bank.payouts.length > 0 ? (
          <ul className="rounded-[22px] bg-card px-4 py-1 text-sm">
            {bank.payouts.map((payout) => (
              <li key={payout.id} className="flex justify-between gap-3 border-b border-[#f0f0f0] py-2 last:border-b-0">
                <span>{LOCATIONS[payout.locationId as LocationId]?.shortName ?? payout.locationId} · {payout.arrivalDate} · {payout.status}</span>
                <span className="tabular">{moneyExact(payout.amount)}</span>
              </li>
            ))}
          </ul>
        ) : null}

        <SectionTitle>{t.bankColumns}</SectionTitle>
        <form action={saveColumnsAction} className="rounded-[22px] bg-card px-4 py-4 text-sm">
          <p className="text-xs text-muted">{t.bankColumnsHint}</p>
          <div className="mt-3 grid gap-2">
            <label>{t.date}<input name="date" defaultValue={bank.columns.date} className="mt-1 w-full rounded-full border border-line bg-paper px-3" /></label>
            <label>{t.note}<input name="description" defaultValue={bank.columns.description} className="mt-1 w-full rounded-full border border-line bg-paper px-3" /></label>
            <label>{t.amount}<input name="amount" defaultValue={bank.columns.amount} className="mt-1 w-full rounded-full border border-line bg-paper px-3" /></label>
            <label>Debit<input name="debit" defaultValue={bank.columns.debit} className="mt-1 w-full rounded-full border border-line bg-paper px-3" /></label>
            <label>Credit<input name="credit" defaultValue={bank.columns.credit} className="mt-1 w-full rounded-full border border-line bg-paper px-3" /></label>
          </div>
          <button type="submit" className="c2-tap mt-3 flex w-full items-center justify-center rounded-full bg-ink text-sm font-semibold text-chile">{t.save}</button>
        </form>

        <ImportCsvForm
          lang={lang}
          month={month}
          locationId={scope === "all" ? "choose" : (scope as LocationId)}
          action={importCsvAction}
        />

        <SectionTitle>{t.bankReview}</SectionTitle>
        {bank.pending.length === 0 ? <p className="px-1 text-sm text-muted">{t.empty}</p> : (
          <ul className="flex flex-col gap-3">
            {bank.pending.map((txn) => (
              <li key={txn.id}>
                <form action={confirmTxnAction} className="rounded-[22px] bg-card px-4 py-3 text-sm">
                  <input type="hidden" name="id" value={txn.id} />
                  <p className="font-semibold">{txn.description}</p>
                  <p className="text-xs text-muted">{txn.date} · {LOCATIONS[txn.locationId as LocationId]?.shortName} · <span className="tabular">{moneyExact(txn.amount)}</span></p>
                  {txn.matchedPayoutId || txn.matchedLedgerKey ? <p className="mt-1 text-xs font-semibold">{t.bankMatched}</p> : null}
                  <label className="mt-2 block">
                    {t.location}
                    <select name="locationId" defaultValue={txn.locationId} className="mt-1 w-full rounded-full border border-line bg-paper px-3">
                      <option value="glendale">Glendale</option>
                      <option value="avondale">Avondale</option>
                    </select>
                  </label>
                  <label className="mt-2 block">
                    {t.account}
                    <select name="accountCode" defaultValue={txn.suggestedAccountCode || accountOptions[0]?.code} className="mt-1 w-full rounded-full border border-line bg-paper px-3">
                      {accountOptions.map((account) => (
                        <option key={account.code} value={account.code}>{account.code} · {account.name}</option>
                      ))}
                    </select>
                  </label>
                  <button type="submit" className="c2-tap mt-3 flex w-full items-center justify-center rounded-full bg-ink text-sm font-semibold text-chile">{t.bankConfirm}</button>
                </form>
              </li>
            ))}
          </ul>
        )}

        <SectionTitle>{t.bankRules}</SectionTitle>
        <form action={addRuleAction} className="rounded-[22px] bg-card px-4 py-4 text-sm">
          <label className="block">{t.bankKeyword}<input name="keyword" required className="mt-1 w-full rounded-full border border-line bg-paper px-3" /></label>
          <label className="mt-2 block">{t.account}
            <select name="accountCode" className="mt-1 w-full rounded-full border border-line bg-paper px-3">
              {accountOptions.map((account) => (
                <option key={account.code} value={account.code}>{account.code} · {account.name}</option>
              ))}
            </select>
          </label>
          <label className="mt-2 block">{t.location}
            <select name="locationId" className="mt-1 w-full rounded-full border border-line bg-paper px-3">
              <option value="">{t.bankAnyLocation}</option>
              <option value="glendale">Glendale</option>
              <option value="avondale">Avondale</option>
            </select>
          </label>
          <button type="submit" className="c2-tap mt-3 flex w-full items-center justify-center rounded-full bg-ink text-sm font-semibold text-chile">{t.bankRuleSave}</button>
        </form>
        {bank.rules.length > 0 ? (
          <ul className="rounded-[22px] bg-card px-4 py-1 text-sm">
            {bank.rules.map((rule) => (
              <li key={rule.id} className="border-b border-[#f0f0f0] py-2 last:border-b-0">{rule.keyword} · {rule.accountCode}{rule.locationId ? ` · ${rule.locationId}` : ""}</li>
            ))}
          </ul>
        ) : null}

        <SectionTitle>{t.bankRecon}</SectionTitle>
        {bank.recon.map((row) => (
          <WhiteCard key={row.locationId} className="px-4 py-4 text-sm">
            {isCombinedScope(scope) ? <p className="mb-2 font-semibold">{LOCATIONS[row.locationId].shortName}</p> : null}
            <p className="flex justify-between"><span>{t.bankStarting}</span><span className="tabular">{moneyExact(row.starting)}</span></p>
            <p className="mt-1 flex justify-between"><span>{t.bankDeposits}</span><span className="tabular">{moneyExact(row.deposits)}</span></p>
            <p className="mt-1 flex justify-between"><span>{t.bankWithdrawals}</span><span className="tabular">{moneyExact(row.expenses)}</span></p>
            <p className="mt-1 flex justify-between font-semibold"><span>{t.bankEnding}</span><span className="tabular">{moneyExact(row.ending)}</span></p>
            <p className="mt-1 flex justify-between"><span>{t.bankStatement}</span><span className="tabular">{row.statementEnding == null ? "—" : moneyExact(row.statementEnding)}</span></p>
            <p className="mt-1 flex justify-between"><span>{t.bankDifference}</span><span className="tabular">{row.difference == null ? "—" : moneyExact(row.difference)}</span></p>
            <p className="mt-1 text-xs text-muted">{row.pending} {t.bankPending}</p>
            <form action={saveBalanceAction} className="mt-3 grid gap-2">
              <input type="hidden" name="locationId" value={row.locationId} />
              <input type="hidden" name="month" value={month} />
              <label>{t.bankStarting}<input name="starting" inputMode="decimal" required defaultValue={row.starting || ""} className="mt-1 w-full rounded-full border border-line bg-paper px-3" /></label>
              <label>{t.bankStatement}<input name="ending" inputMode="decimal" className="mt-1 w-full rounded-full border border-line bg-paper px-3" /></label>
              <button type="submit" className="c2-tap flex w-full items-center justify-center rounded-full bg-ink text-sm font-semibold text-chile">{t.bankSaveBalance}</button>
            </form>
          </WhiteCard>
        ))}
      </Body>
    </>
  );
}

function shiftMonth(month: string, delta: number): string {
  const [year, value] = month.split("-").map(Number);
  const index = year * 12 + (value - 1) + delta;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}
