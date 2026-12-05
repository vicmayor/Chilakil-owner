import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { getLocationScope } from "@/lib/scope";
import { getLang } from "@/lib/lang";
import { dict } from "@/lib/i18n";
import { phoenixToday } from "@/lib/dates";
import { moneyExact } from "@/lib/format";
import { LOCATIONS, type LocationId } from "@/lib/location";
import { parsePayMethod } from "@/lib/cash-wages";
import { listCashWages, listPayrollWorkers } from "@/lib/accounting-store";
import { setPayMethodAction } from "@/app/actions/accounting";
import { PageHeader } from "@/components/design/page-header";
import { Body, EmptyCard, Footnote, SectionTitle } from "@/components/design/c2";
import { CashPayrollForms } from "@/components/cash-payroll-forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: dict(await getLang()).accounting.cashTitle };
}

export default async function CashPayrollPage() {
  const session = await requireSession();
  const lang = await getLang();
  const t = dict(lang).accounting;
  const scope = await getLocationScope();
  if (session.role !== "owner") {
    return (
      <>
        <PageHeader title={t.cashTitle} scope={scope} />
        <Body>
          <EmptyCard title={t.ownerOnly} />
        </Body>
      </>
    );
  }

  const [workers, payments] = await Promise.all([listPayrollWorkers(), listCashWages(scope)]);
  const methods = [
    ["payroll", t.methodPayroll],
    ["cash", t.methodCash],
    ["mixed", t.methodMixed],
  ] as const;

  return (
    <>
      <PageHeader title={t.cashTitle} subtitle={t.payMethod} scope={scope} />
      <Body>
        <p className="px-1 text-sm leading-5 text-muted">{t.cashIntro}</p>
        <Link href="/accounting/taxes" className="text-sm font-semibold text-ink">
          {t.taxes}
        </Link>
        <SectionTitle>{t.payMethod}</SectionTitle>
        {workers.length === 0 ? <p className="px-1 text-sm text-muted">{t.cashPeopleEmpty}</p> : (
          <ul className="flex flex-col gap-3">
            {workers.map((worker) => {
              const current = parsePayMethod(worker.payMethod) ?? "payroll";
              return (
                <li key={worker.id} className="rounded-[22px] bg-card px-4 py-3">
                  <p className="text-[15px] font-semibold">{worker.name}</p>
                  <p className="text-xs text-muted">{worker.teamEmployeeId ? t.fromTeam : t.addedByHand}</p>
                  <form action={setPayMethodAction} className="mt-2 grid grid-cols-3 gap-2">
                    <input type="hidden" name="workerId" value={worker.id} />
                    {methods.map(([id, label]) => (
                      <button
                        key={id}
                        type="submit"
                        name="payMethod"
                        value={id}
                        aria-pressed={current === id}
                        className={`rounded-[22px] px-2 py-3 text-sm font-semibold ${current === id ? "bg-chile text-ink" : "bg-paper text-ink"}`}
                      >
                        {label}
                      </button>
                    ))}
                  </form>
                </li>
              );
            })}
          </ul>
        )}
        <CashPayrollForms
          lang={lang}
          today={phoenixToday()}
          locationId={scope === "all" ? "choose" : (scope as LocationId)}
          workers={workers.map((worker) => ({ id: worker.id, name: worker.name }))}
        />
        <SectionTitle>{t.cashWages}</SectionTitle>
        {payments.length === 0 ? <p className="px-1 text-sm text-muted">{t.cashEmpty}</p> : (
          <ul className="rounded-[22px] bg-card px-4 py-1">
            {payments.map((payment) => (
              <li key={payment.id} className="border-b border-[#f0f0f0] py-3 last:border-b-0">
                <div className="flex items-baseline justify-between gap-3">
                  <span>
                    <span className="block text-[15px] font-semibold">{payment.workerName}</span>
                    <span className="text-xs text-muted">
                      {LOCATIONS[payment.locationId].shortName} · {payment.date}
                    </span>
                  </span>
                  <span className="tabular font-semibold">{moneyExact(payment.amount)}</span>
                </div>
                <p className="mt-1 text-xs text-muted">
                  {payment.periodStart} – {payment.periodEnd}
                  {payment.note ? ` · ${payment.note}` : ""}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {payment.paidFrom === "owner" ? t.paidOwner : t.paidBusiness}
                  {payment.receiptId ? (
                    <>
                      {" · "}
                      <a href={`/api/accounting/receipt/${payment.receiptId}`} className="font-semibold text-ink">{t.receipt}</a>
                    </>
                  ) : null}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {payment.estimatedPay == null
                    ? t.noTeamHours
                    : `${t.estimateVsPaid} ${moneyExact(payment.estimatedPay)} · ${payment.hours} ${t.hours}`}
                </p>
              </li>
            ))}
          </ul>
        )}
        <Footnote>{t.cashPosted}</Footnote>
      </Body>
    </>
  );
}
