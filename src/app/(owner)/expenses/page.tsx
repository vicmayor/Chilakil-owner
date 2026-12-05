import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { getLocationScope } from "@/lib/scope";
import { locationIdsForScope, isCombinedScope, isLocationId } from "@/lib/location";
import { phoenixToday } from "@/lib/dates";
import { moneyExact } from "@/lib/format";
import { dict, expenseCategoryName, placeTitle, scopeName, shortDate } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { Accordion } from "@/components/design/accordion";
import { TopBar } from "@/components/top-bar";
import { Card, CombinedBadge, LocationDot } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  return { title: dict(await getLang()).expenses.meta };
}

export default async function ExpensesPage() {
  const scope = await getLocationScope();
  const lang = await getLang();
  const t = dict(lang);
  const ids = locationIdsForScope(scope);
  const today = phoenixToday();
  const expenses = await prisma.expense.findMany({
    where: { locationId: { in: ids } },
    orderBy: [{ date: "desc" }, { amount: "desc" }],
  });

  const total = expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const todayTotal = expenses.filter((expense) => expense.date === today).reduce((sum, expense) => sum + expense.amount, 0);

  return (
    <>
      <TopBar title={t.expenses.title} subtitle={t.expenses.subtitle} scope={scope} />
      <main className="space-y-4 px-4 py-4 md:px-6">
        <Card>
          {isCombinedScope(scope) ? <CombinedBadge lang={lang} /> : <LocationDot id={ids[0]} />}
          <p className="font-display mt-2 text-3xl font-extrabold tabular">{moneyExact(todayTotal)}</p>
          <p className="text-sm text-muted">
            {t.expenses.bookedToday}
            {isCombinedScope(scope) ? ` · ${scopeName(lang, scope)}` : ""}
          </p>
          <p className="mt-2 text-xs text-muted">{t.expenses.windowTotal(moneyExact(total))}</p>
        </Card>

        {ids.map((id) => {
          const rows = expenses.filter((expense) => expense.locationId === id);
          const sum = rows.reduce((totalForPlace, expense) => totalForPlace + expense.amount, 0);
          return (
            <Accordion
              key={id}
              title={isLocationId(id) ? placeTitle(lang, id) : id}
              count={rows.length}
              lang={lang}
              defaultOpen
            >
              <div className="mb-2 flex items-center justify-between">
                <LocationDot id={id} />
                <span className="tabular text-sm font-extrabold">{moneyExact(sum)}</span>
              </div>
              <ul className="divide-y divide-line">
                {rows.map((expense) => (
                  <li key={expense.id} className="flex items-start justify-between gap-3 py-2.5">
                    <div>
                      <p className="text-sm font-medium">
                        {expense.vendor}
                        {expense.recurring ? (
                          <span className="ml-2 text-[10px] font-bold uppercase text-muted">{t.ui.recurring}</span>
                        ) : null}
                      </p>
                      <p className="text-xs text-muted">
                        {expenseCategoryName(lang, expense.category)} · {shortDate(lang, expense.date)}
                        {expense.notes ? ` · ${expense.notes}` : ""}
                      </p>
                    </div>
                    <p className="tabular text-sm font-semibold">{moneyExact(expense.amount)}</p>
                  </li>
                ))}
              </ul>
            </Accordion>
          );
        })}
      </main>
    </>
  );
}
