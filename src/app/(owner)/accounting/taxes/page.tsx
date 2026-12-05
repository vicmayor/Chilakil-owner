import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { getLocationScope } from "@/lib/scope";
import { getLang } from "@/lib/lang";
import { dict, scopeName } from "@/lib/i18n";
import { phoenixToday } from "@/lib/dates";
import { moneyExact } from "@/lib/format";
import { LOCATIONS } from "@/lib/location";
import { setTaxLineAction, setTaxPresetAction } from "@/app/actions/accounting";
import { loadTaxInputs, syncLedger, taxViews } from "@/lib/accounting-store";
import { PageHeader } from "@/components/design/page-header";
import { Body, EmptyCard, Footnote, SectionTitle, WhiteCard } from "@/components/design/c2";

export async function generateMetadata(): Promise<Metadata> {
  return { title: dict(await getLang()).accounting.taxesTitle };
}

export default async function TaxesPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const session = await requireSession();
  const lang = await getLang();
  const t = dict(lang).accounting;
  const scope = await getLocationScope();
  if (session.role !== "owner") {
    return (
      <>
        <PageHeader title={t.taxesTitle} scope={scope} />
        <Body>
          <EmptyCard title={t.ownerOnly} />
        </Body>
      </>
    );
  }

  const params = await searchParams;
  const todayYear = Number(phoenixToday().slice(0, 4));
  const year = /^\d{4}$/.test(params.year ?? "") ? Number(params.year) : todayYear;
  await syncLedger(session.id);
  const loaded = await loadTaxInputs(year);
  const pack = taxViews(scope, year, lang, loaded);
  const activeMonths = pack.tpt.months.filter((month) => month.square || month.uber || month.doordash);

  return (
    <>
      <PageHeader title={t.taxesTitle} subtitle={`${year} · ${scopeName(lang, scope)}`} scope={scope}>
        <div className="flex items-center justify-between text-sm text-panel-muted">
          <Link href={`/accounting/taxes?year=${year - 1}`} className="min-h-0">{year - 1}</Link>
          <span className="tabular text-white">{year}</span>
          <Link href={`/accounting/taxes?year=${year + 1}`} className="min-h-0">{year + 1}</Link>
        </div>
      </PageHeader>
      <Body>
        <WhiteCard className="bg-chile px-4 py-4 text-ink">
          <p className="text-[15px] font-semibold leading-6">{t.disclaimer}</p>
        </WhiteCard>
        <a
          href={`/api/accounting/tax-pack?year=${year}`}
          className="c2-tap flex w-full items-center justify-center rounded-full bg-ink px-4 text-[15px] font-semibold text-chile"
        >
          {t.pack}
        </a>
        <p className="px-1 text-xs text-muted">{t.packHint}</p>

        <SectionTitle>{t.profit}</SectionTitle>
        <WhiteCard className="px-4 py-4">
          <div className="flex items-baseline justify-between">
            <span>{t.incomeTotal}</span>
            <span className="tabular font-semibold">{moneyExact(pack.pnl.incomeTotal)}</span>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span>{t.expenseTotal}</span>
            <span className="tabular font-semibold">{moneyExact(pack.pnl.expenseTotal)}</span>
          </div>
          <div className="mt-2 flex items-baseline justify-between text-base font-semibold">
            <span>{t.profit}</span>
            <span className="tabular">{moneyExact(pack.pnl.profit)}</span>
          </div>
          {pack.pnl.combined ? (
            <ul className="mt-3 border-t border-[#f0f0f0] pt-2">
              {pack.pnl.byLocation.map((part) => (
                <li key={part.locationId} className="flex justify-between py-1 text-sm">
                  <span>{LOCATIONS[part.locationId].shortName}</span>
                  <span className="tabular">{moneyExact(part.profit)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </WhiteCard>

        <SectionTitle>{t.taxLines}</SectionTitle>
        <p className="px-1 text-xs leading-5 text-muted">{t.taxLineHint}</p>
        <form action={setTaxPresetAction} className="grid grid-cols-3 gap-2">
          {([
            ["schedule_c", t.presetScheduleC, t.presetScheduleCNote],
            ["form_1065", t.preset1065, t.preset1065Note],
            ["form_1120s", t.preset1120s, t.preset1120sNote],
          ] as const).map(([id, label, note]) => (
            <button
              key={id}
              type="submit"
              name="preset"
              value={id}
              aria-pressed={loaded.preset === id}
              className={`rounded-[22px] px-2 py-3 text-center ${loaded.preset === id ? "bg-chile text-ink" : "bg-card text-ink"}`}
            >
              <span className="block text-sm font-semibold">{label}</span>
              <span className="mt-0.5 block text-[11px] leading-4">{note}</span>
            </button>
          ))}
        </form>
        <ul className="rounded-[22px] bg-card px-4 py-1">
          {pack.groups.map((group) => (
            <li key={group.taxLine} className="flex items-baseline justify-between gap-3 border-b border-[#f0f0f0] py-3 last:border-b-0">
              <span className="min-w-0 text-[15px]">{group.taxLine === "Unmapped" ? t.unmapped : group.taxLine}</span>
              <span className="tabular font-semibold">{moneyExact(group.amount)}</span>
            </li>
          ))}
        </ul>
        <ul className="flex flex-col gap-3">
          {loaded.accounts.map((account) => (
            <li key={account.code}>
              <form action={setTaxLineAction} className="rounded-[22px] bg-card px-4 py-3">
                <p className="tabular text-xs text-muted">{account.code} · {lang === "en" ? account.nameEn : account.nameEs}</p>
                <div className="mt-2 flex gap-2">
                  <input type="hidden" name="code" value={account.code} />
                  <input name="taxLine" defaultValue={account.taxLine} className="min-w-0 flex-1 rounded-full border border-line bg-paper px-3 text-sm" />
                  <button type="submit" className="rounded-full bg-ink px-4 text-sm font-semibold text-chile">{t.save}</button>
                </div>
              </form>
            </li>
          ))}
        </ul>

        <SectionTitle>{t.tpt}</SectionTitle>
        <TptTable
          rows={pack.tpt.quarters}
          labels={{ square: t.squareTax, uber: t.uberTax, doorDash: t.doorDashTax, owes: t.tptOwes, marketplace: t.tptMarketplace }}
        />
        {activeMonths.length > 0 ? (
          <TptTable
            rows={activeMonths}
            labels={{ square: t.squareTax, uber: t.uberTax, doorDash: t.doorDashTax, owes: t.tptOwes, marketplace: t.tptMarketplace }}
          />
        ) : null}
        <WhiteCard className="px-4 py-3">
          <div className="flex justify-between text-sm">
            <span>{year}</span>
            <span className="tabular font-semibold">{moneyExact(pack.tpt.yearTotal.restaurantOwes)}</span>
          </div>
        </WhiteCard>
        <Footnote>{t.tptDoorDash}</Footnote>

        <SectionTitle>{t.payroll}</SectionTitle>
        <WhiteCard className="px-4 py-4">
          <div className="flex justify-between"><span>{t.hours}</span><span className="tabular font-semibold">{pack.payroll.hours}</span></div>
          <div className="mt-2 flex justify-between"><span>{t.pay}</span><span className="tabular font-semibold">{moneyExact(pack.payroll.pay)}</span></div>
          {pack.payroll.combined ? (
            <ul className="mt-3 border-t border-[#f0f0f0] pt-2 text-sm">
              {pack.payroll.byLocation.map((part) => (
                <li key={part.locationId} className="flex justify-between py-1">
                  <span>{LOCATIONS[part.locationId].shortName}</span>
                  <span className="tabular">{moneyExact(part.pay)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </WhiteCard>
        {pack.payroll.people.length === 0 ? <p className="px-1 text-sm text-muted">{t.noLabor}</p> : (
          <ul className="rounded-[22px] bg-card px-4 py-1">
            {pack.payroll.people.map((person) => (
              <li key={`${person.locationId}-${person.employeeId}`} className="flex justify-between gap-3 border-b border-[#f0f0f0] py-3 last:border-b-0">
                <span>
                  <span className="block text-[15px]">{person.employeeName}</span>
                  <span className="text-xs text-muted">{LOCATIONS[person.locationId].shortName} · {person.hours} {t.hours}</span>
                </span>
                <span className="tabular font-semibold">{moneyExact(person.pay)}</span>
              </li>
            ))}
          </ul>
        )}

        <SectionTitle action={<Link href="/accounting/payroll" className="text-sm text-muted">{t.cashLink}</Link>}>{t.cashWages}</SectionTitle>
        <Footnote>{t.cashFlagNote}</Footnote>
        <WhiteCard className="px-4 py-4">
          <div className="flex justify-between">
            <span>{t.cashYear}</span>
            <span className="tabular font-semibold">{moneyExact(pack.cash.yearTotal)}</span>
          </div>
        </WhiteCard>
        {pack.cash.workers.length === 0 ? <p className="px-1 text-sm text-muted">{t.cashEmpty}</p> : (
          <ul className="rounded-[22px] bg-card px-4 py-1">
            {pack.cash.workers.map((person) => (
              <li key={person.workerId} className="border-b border-[#f0f0f0] py-3 last:border-b-0">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[15px] font-semibold">{person.workerName}</span>
                  <span className="tabular font-semibold">{moneyExact(person.yearTotal)}</span>
                </div>
                <p className="mt-1 text-xs text-muted">
                  {person.quarters.map((quarter) => `${quarter.quarter} ${moneyExact(quarter.amount)}`).join(" · ")}
                </p>
                <p className="mt-1 text-xs font-semibold text-danger">{t.cashFlag}</p>
              </li>
            ))}
          </ul>
        )}

        <SectionTitle>{t.contributions}</SectionTitle>
        <Footnote>{t.contributionsNote}</Footnote>
        <WhiteCard className="px-4 py-4">
          <div className="flex justify-between">
            <span>{t.cashYear}</span>
            <span className="tabular font-semibold">{moneyExact(pack.contributions.yearTotal)}</span>
          </div>
          <ul className="mt-3 border-t border-[#f0f0f0] pt-2 text-sm">
            {pack.contributions.byLocation.map((part) => (
              <li key={part.locationId} className="flex justify-between py-1">
                <span>{LOCATIONS[part.locationId].shortName}</span>
                <span className="tabular">{moneyExact(part.amount)}</span>
              </li>
            ))}
            {pack.contributions.quarters.map((quarter) => (
              <li key={quarter.quarter} className="flex justify-between py-1 text-muted">
                <span>{quarter.quarter}</span>
                <span className="tabular">{moneyExact(quarter.amount)}</span>
              </li>
            ))}
          </ul>
        </WhiteCard>

        <SectionTitle>{t.vendors}</SectionTitle>
        {pack.vendors.length === 0 ? <p className="px-1 text-sm text-muted">{t.empty}</p> : (
          <ul className="rounded-[22px] bg-card px-4 py-1">
            {pack.vendors.map((vendor) => (
              <li key={vendor.vendor} className="flex items-center justify-between gap-3 border-b border-[#f0f0f0] py-3 last:border-b-0">
                <span>
                  <span className="block text-[15px]">{vendor.vendor}</span>
                  <span className={`text-xs font-semibold ${vendor.form1099 ? "text-danger" : "text-muted"}`}>{vendor.form1099 ? t.form1099 : t.under600}</span>
                </span>
                <span className="tabular font-semibold">{moneyExact(vendor.amount)}</span>
              </li>
            ))}
          </ul>
        )}

        <SectionTitle>{t.receipts}</SectionTitle>
        {pack.receipts.length === 0 ? <p className="px-1 text-sm text-muted">{t.noReceipts}</p> : (
          <>
            <a href={`/api/accounting/receipts?year=${year}`} className="c2-tap inline-flex items-center justify-center rounded-full border border-line bg-card px-4 text-sm font-semibold">{t.downloadReceipts}</a>
            <ul className="rounded-[22px] bg-card px-4 py-1">
              {pack.receipts.map((receipt) => (
                <li key={receipt.id} className="border-b border-[#f0f0f0] py-3 last:border-b-0">
                  <a href={`/api/accounting/receipt/${receipt.id}`} className="flex items-baseline justify-between gap-3">
                    <span>
                      <span className="block text-[15px]">{receipt.vendor || receipt.name}</span>
                      <span className="text-xs text-muted">{receipt.date} · {receipt.locationId}</span>
                    </span>
                    <span className="tabular">{moneyExact(receipt.amount)}</span>
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
      </Body>
    </>
  );
}

function TptTable({
  rows,
  labels,
}: {
  rows: { key: string; square: number; uber: number; doordash: number; restaurantOwes: number; marketplaceRemits: number }[];
  labels: { square: string; uber: string; doorDash: string; owes: string; marketplace: string };
}) {
  return (
    <div className="overflow-x-auto rounded-[22px] bg-card">
      <table className="w-full min-w-[520px] text-left text-sm">
        <thead>
          <tr className="text-xs text-muted">
            <th className="px-3 py-2 font-medium" />
            <th className="px-2 py-2 font-medium">{labels.square}</th>
            <th className="px-2 py-2 font-medium">{labels.uber}</th>
            <th className="px-2 py-2 font-medium">{labels.doorDash}</th>
            <th className="px-2 py-2 font-medium">{labels.owes}</th>
            <th className="px-3 py-2 font-medium">{labels.marketplace}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="border-t border-[#f0f0f0]">
              <td className="px-3 py-2 font-medium">{row.key}</td>
              <td className="tabular px-2 py-2">{moneyExact(row.square)}</td>
              <td className="tabular px-2 py-2">{moneyExact(row.uber)}</td>
              <td className="tabular px-2 py-2">{moneyExact(row.doordash)}</td>
              <td className="tabular px-2 py-2 font-semibold">{moneyExact(row.restaurantOwes)}</td>
              <td className="tabular px-3 py-2">{moneyExact(row.marketplaceRemits)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
