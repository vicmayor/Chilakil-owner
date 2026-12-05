import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { getLocationScope } from "@/lib/scope";
import { getLang } from "@/lib/lang";
import { dict, scopeName } from "@/lib/i18n";
import { phoenixToday } from "@/lib/dates";
import { moneyExact, pct } from "@/lib/format";
import { isCombinedScope, LOCATIONS, type LocationId } from "@/lib/location";
import { anchorParam, changeRatio, parsePeriod, periodRange, shiftAnchor } from "@/lib/accounting";
import { listAccounts, loadStatement, syncLedger } from "@/lib/accounting-store";
import { PageHeader } from "@/components/design/page-header";
import { Body, ChangePill, EmptyCard, Footnote, SectionTitle, WhiteCard } from "@/components/design/c2";
import { AccountingEntryForm } from "@/components/accounting-entry-form";
import { adBooksNote } from "@/lib/ads-store";
import { AD_PLATFORM_NAMES } from "@/lib/ads";
import { monthText } from "@/components/marketing/parts";

export async function generateMetadata(): Promise<Metadata> {
  return { title: dict(await getLang()).accounting.meta };
}

export default async function AccountingPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; at?: string }>;
}) {
  const session = await requireSession();
  const lang = await getLang();
  const t = dict(lang).accounting;
  const scope = await getLocationScope();
  if (session.role !== "owner") {
    return (
      <>
        <PageHeader title={t.title} scope={scope} />
        <Body>
          <EmptyCard title={t.ownerOnly} />
        </Body>
      </>
    );
  }

  const params = await searchParams;
  const anchor = parsePeriod(params.view, params.at, phoenixToday());
  const range = periodRange(anchor);
  const prior = periodRange(shiftAnchor(anchor, -1));
  await syncLedger(session.id);
  const [statement, previous, accounts, ads] = await Promise.all([
    loadStatement(scope, range, lang),
    loadStatement(scope, prior, lang),
    listAccounts(),
    adBooksNote(scope, range),
  ]);
  const tm = dict(lang).marketing.books;
  const delta = changeRatio(statement.profit, previous.profit);
  const query = (next = anchor) => `/accounting?view=${next.view}&at=${anchorParam(next)}`;
  const expenseAccounts = accounts
    .filter((account) => account.kind === "cogs" || account.kind === "expense")
    .map((account) => ({ code: account.code, name: lang === "en" ? account.nameEn : account.nameEs }));

  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} scope={scope}>
        <div className="grid grid-cols-3 gap-2" role="tablist" aria-label={t.period}>
          {([
            ["month", t.month, `/accounting?view=month&at=${anchor.year}-${String(anchor.month).padStart(2, "0")}`],
            ["quarter", t.quarter, `/accounting?view=quarter&at=${anchor.year}-Q${anchor.quarter}`],
            ["year", t.year, `/accounting?view=year&at=${anchor.year}`],
          ] as const).map(([id, label, href]) => (
            <Link
              key={id}
              href={href}
              role="tab"
              aria-selected={anchor.view === id}
              className={`inline-flex items-center justify-center rounded-full text-sm font-semibold ${anchor.view === id ? "bg-chile text-ink" : "bg-panel-2 text-white"}`}
            >
              {label}
            </Link>
          ))}
        </div>
        <div className="flex flex-col items-center gap-1 text-sm text-panel-muted">
          <span className="tabular">{range.start} – {range.end}</span>
          <div className="flex w-full justify-between">
            <Link href={query(shiftAnchor(anchor, -1))} className="min-h-0">{t.previous}</Link>
            <Link href={query(shiftAnchor(anchor, 1))} className="min-h-0">{t.next}</Link>
          </div>
        </div>
        <div className="pt-1 text-center">
          <div className="text-sm text-panel-muted">{t.profit} · {scopeName(lang, scope)}</div>
          <div className="tabular mt-1 text-[44px] font-semibold leading-tight tracking-[-0.03em]">{moneyExact(statement.profit)}</div>
        </div>
        {delta != null ? <ChangePill change={delta} label={t.vsPrior} /> : <p className="text-center text-sm text-panel-soft">{t.priorProfit} {moneyExact(previous.profit)}</p>}
        {isCombinedScope(scope) ? <p className="text-center text-[13px] text-panel-soft">{t.combinedNote}</p> : null}
      </PageHeader>
      <Body>
        <div className="flex gap-2">
          <a href={`/api/accounting/pnl?format=pdf&view=${anchor.view}&at=${anchorParam(anchor)}`} className="c2-tap inline-flex flex-1 items-center justify-center rounded-full bg-ink text-sm font-semibold text-chile">{t.exportPdf}</a>
          <a href={`/api/accounting/pnl?format=xlsx&view=${anchor.view}&at=${anchorParam(anchor)}`} className="c2-tap inline-flex flex-1 items-center justify-center rounded-full border border-line bg-card text-sm font-semibold">{t.exportXlsx}</a>
        </div>
        <Link href="/accounting/bank" className="c2-tap flex items-center justify-between rounded-[22px] bg-card px-4 py-4">
          <span>
            <span className="block text-[15px] font-semibold">{t.bankTitle}</span>
            <span className="text-[13px] text-muted">{t.bankGap}</span>
          </span>
          <span aria-hidden>›</span>
        </Link>
        <Link href="/accounting/payroll" className="c2-tap flex items-center justify-between rounded-[22px] bg-card px-4 py-4">
          <span>
            <span className="block text-[15px] font-semibold">{t.cashTitle}</span>
            <span className="text-[13px] text-muted">{t.cashHint}</span>
          </span>
          <span aria-hidden>›</span>
        </Link>
        <Link href="/accounting/taxes" className="c2-tap flex items-center justify-between rounded-[22px] bg-card px-4 py-4">
          <span>
            <span className="block text-[15px] font-semibold">{t.taxes}</span>
            <span className="text-[13px] text-muted">{t.packHint}</span>
          </span>
          <span aria-hidden>›</span>
        </Link>
        <SectionTitle action={<Link href="/accounting/accounts" className="text-sm text-muted">{t.accounts}</Link>}>{t.income}</SectionTitle>
        <Lines rows={[...statement.income, ...statement.contra]} empty={t.empty} totalLabel={t.incomeTotal} total={statement.incomeTotal} />
        <SectionTitle>{t.cogs}</SectionTitle>
        <Lines rows={statement.cogs} empty={t.empty} />
        <SectionTitle>{t.expenses}</SectionTitle>
        <Lines rows={statement.expenses} empty={t.empty} totalLabel={t.expenseTotal} total={statement.expenseTotal} />
        {statement.expenses.some((row) => row.code === "5200") ? null : <Footnote>{t.noLabor}</Footnote>}
        {ads.posted.length > 0 ? (
          <Footnote>
            {tm.included(
              moneyExact(ads.posted.reduce((sum, row) => sum + row.amount, 0)),
              ads.posted.map((row) => AD_PLATFORM_NAMES[row.platform]).join(", "),
            )}
          </Footnote>
        ) : null}
        {ads.skipped.map((row) => (
          <Footnote key={`${row.platform}-${row.locationId}-${row.month}`}>
            {tm.skipped(AD_PLATFORM_NAMES[row.platform], LOCATIONS[row.locationId].shortName, monthText(lang, row.month), moneyExact(row.amount))}
          </Footnote>
        ))}
        {ads.untagged > 0 ? <Footnote>{tm.untagged(moneyExact(ads.untagged))}</Footnote> : null}
        {ads.posted.length > 0 || ads.skipped.length > 0 ? <Footnote>{tm.hint}</Footnote> : null}
        <WhiteCard className="px-4 py-4">
          <div className="flex items-baseline justify-between">
            <span className="text-base font-semibold">{t.profit}</span>
            <span className="tabular text-2xl font-semibold">{moneyExact(statement.profit)}</span>
          </div>
          <p className="mt-1 text-[13px] text-muted">{t.priorProfit}: {moneyExact(previous.profit)}{delta != null ? ` · ${pct(delta)}` : ""}</p>
        </WhiteCard>
        {isCombinedScope(scope) ? (
          <ul className="rounded-[22px] bg-card px-4 py-2">
            {statement.byLocation.map((part) => (
              <li key={part.locationId} className="flex items-center justify-between border-b border-[#f0f0f0] py-3 last:border-b-0">
                <span>{LOCATIONS[part.locationId].shortName}</span>
                <span className="tabular font-semibold">{moneyExact(part.profit)}</span>
              </li>
            ))}
          </ul>
        ) : null}
        <SectionTitle>{t.contributions}</SectionTitle>
        <WhiteCard className="px-4 py-4">
          <div className="flex items-baseline justify-between">
            <span>{t.contributions}</span>
            <span className="tabular font-semibold">{moneyExact(statement.equityTotal)}</span>
          </div>
          {isCombinedScope(scope) ? (
            <ul className="mt-3 border-t border-[#f0f0f0] pt-2 text-sm">
              {statement.byLocation.map((part) => (
                <li key={part.locationId} className="flex justify-between py-1">
                  <span>{LOCATIONS[part.locationId].shortName}</span>
                  <span className="tabular">{moneyExact(part.contributions)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </WhiteCard>
        <Footnote>{t.contributionsNote}</Footnote>
        <SectionTitle>{t.liabilities}</SectionTitle>
        <Lines rows={statement.liabilities} empty={t.liabilitiesNote} />
        <Footnote>{t.liabilitiesNote}</Footnote>
        <SectionTitle>{t.payouts}</SectionTitle>
        <Lines rows={statement.memos} empty={t.payoutsNote} />
        <Footnote>{t.payoutsNote}</Footnote>
        <AccountingEntryForm
          lang={lang}
          today={phoenixToday()}
          locationId={scope === "all" ? "choose" : (scope as LocationId)}
          accounts={expenseAccounts}
        />
      </Body>
    </>
  );
}

function Lines({
  rows,
  empty,
  totalLabel,
  total,
}: {
  rows: { code: string; name: string; amount: number }[];
  empty: string;
  totalLabel?: string;
  total?: number;
}) {
  if (rows.length === 0) return <p className="px-1 text-sm text-muted">{empty}</p>;
  return (
    <ul className="rounded-[22px] bg-card px-4 py-1">
      {rows.map((row) => (
        <li key={row.code} className="flex items-baseline justify-between gap-3 border-b border-[#f0f0f0] py-3 last:border-b-0">
          <span className="min-w-0">
            <span className="tabular text-xs text-muted">{row.code}</span>
            <span className="mt-0.5 block text-[15px]">{row.name}</span>
          </span>
          <span className="tabular font-semibold">{moneyExact(row.amount)}</span>
        </li>
      ))}
      {totalLabel != null && total != null ? (
        <li className="flex items-baseline justify-between py-3 font-semibold">
          <span>{totalLabel}</span>
          <span className="tabular">{moneyExact(total)}</span>
        </li>
      ) : null}
    </ul>
  );
}
