import type { ReactNode } from "react";
import { prisma } from "@/lib/db";
import { getLocationScope } from "@/lib/scope";
import { locationIdsForScope, isCombinedScope } from "@/lib/location";
import { phoenixToday, shiftIsoDate } from "@/lib/dates";
import { moneyExact, number, pct } from "@/lib/format";
import { dict, platformName, scopeName, shortDate } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { TopBar } from "@/components/top-bar";
import { DoorDashWeeklySection } from "@/components/doordash-weekly-section";
import { UberEatsWeeklySection } from "@/components/ubereats-weekly-section";
import { Card, CombinedBadge, LocationDot, SampleBadge } from "@/components/ui";

export async function DeliveryPlatformPage({
  platform,
  belowHeader,
}: {
  platform: "doordash" | "ubereats" | "grubhub";
  belowHeader?: ReactNode;
}) {
  const scope = await getLocationScope();
  const lang = await getLang();
  const t = dict(lang).delivery;
  const ids = locationIdsForScope(scope);
  const today = phoenixToday();
  const dates = [0, -1, -2, -3, -4].map((d) => shiftIsoDate(today, d));

  const [summaries, integrations] = await Promise.all([
    prisma.deliverySummary.findMany({
      where: { locationId: { in: ids }, platform, date: { in: dates } },
      orderBy: { date: "desc" },
    }),
    prisma.integrationConfig.findMany({
      where: { locationId: { in: ids }, provider: platform },
    }),
  ]);

  const todayRows = summaries.filter((row) => row.date === today);
  const name = platformName(lang, platform);

  return (
    <>
      <TopBar title={name} subtitle={t.subtitle} scope={scope} />
      {belowHeader}
      <main className="space-y-4 px-4 py-4 md:px-6">
        {platform === "doordash" ? <DoorDashWeeklySection /> : null}
        {platform === "ubereats" ? <UberEatsWeeklySection /> : null}
        {summaries.length > 0 ? (
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">{t.daily}</h2>
            <SampleBadge lang={lang} />
          </div>
        ) : null}
        {isCombinedScope(scope) && todayRows.length > 1 ? (
          <Card>
            <CombinedBadge lang={lang} />
            <p className="font-display mt-2 text-3xl font-extrabold tabular">
              {moneyExact(todayRows.reduce((sum, row) => sum + row.gross, 0))}
            </p>
            <p className="text-sm text-muted">
              {scopeName(lang, scope)} · {t.grossToday(name)}
            </p>
          </Card>
        ) : null}

        {ids.map((id) => {
          const row = todayRows.find((item) => item.locationId === id);
          const integration = integrations.find((item) => item.locationId === id);
          if (!row) {
            return (
              <Card key={id}>
                <LocationDot id={id} />
                <p className="mt-2 text-sm text-muted">{t.noToday(name)}</p>
              </Card>
            );
          }
          const feeRate = row.gross > 0 ? (row.commission + row.otherFees) / row.gross : 0;
          return (
            <Card key={id}>
              <LocationDot id={id} />
              <p className="font-display mt-2 text-3xl font-extrabold tabular">{moneyExact(row.gross)}</p>
              <p className="text-sm text-muted">{t.ordersNet(number(row.orderCount), moneyExact(row.net))}</p>
              <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <Field label={t.commission} value={moneyExact(row.commission)} />
                <Field label={t.otherFees} value={moneyExact(row.otherFees)} />
                <Field label={t.feeRate} value={pct(feeRate)} />
                <Field label={t.avgPrep} value={`${row.avgPrepMinutes ?? "—"} ${dict(lang).ui.min}`} />
                <Field label={t.cancelled} value={String(row.cancelledOrders)} />
                <Field label={t.refunds} value={moneyExact(row.refunds)} />
              </dl>
              {integration ? (
                <p className="mt-3 rounded-[22px] bg-paper px-3 py-2 text-xs text-muted">
                  {t.integration(
                    integration.status,
                    integration.secretRef,
                    integration.storeRef ? t.storeRef(integration.storeRef) : "",
                  )}
                </p>
              ) : null}
            </Card>
          );
        })}

        <Card>
          <h2 className="text-sm font-semibold">{t.last5}</h2>
          <ul className="mt-2 space-y-2">
            {dates.map((date) => {
              const rows = summaries.filter((item) => item.date === date);
              return (
                <li key={date} className="rounded-[22px] bg-paper px-3 py-2 text-sm">
                  <p className="text-xs font-semibold text-muted">{shortDate(lang, date)}</p>
                  {ids.map((id) => {
                    const row = rows.find((item) => item.locationId === id);
                    return (
                      <p key={id} className="flex justify-between">
                        <LocationDot id={id} />
                        <span className="tabular">{row ? `${moneyExact(row.gross)} · ${row.orderCount}` : "—"}</span>
                      </p>
                    );
                  })}
                </li>
              );
            })}
          </ul>
        </Card>
      </main>
    </>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="tabular font-medium">{value}</dd>
    </div>
  );
}
