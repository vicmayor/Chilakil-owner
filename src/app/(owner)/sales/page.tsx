import { SalesDashboard } from "@/components/sales-dashboard";
import { getSalesRecords } from "@/lib/sales";
import { getLocationScope } from "@/lib/scope";
import { getLang } from "@/lib/lang";
import { phoenixSunday, phoenixToday, shiftIsoDate } from "@/lib/dates";
import { locationIdsForScope } from "@/lib/location";
import { buildWeekSales, change, dayFigures, featuredDate, latestImportAt } from "@/lib/owner-views";

import type { Metadata } from "next";
import { dict } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  return { title: dict(await getLang()).sales.title };
}
export const dynamic = "force-dynamic";

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export default async function SalesPage({ searchParams }: PageProps<"/sales">) {
  const params = await searchParams;
  const mode = params.v === "day" ? "day" : "week";
  const scope = await getLocationScope();
  const lang = await getLang();
  const today = phoenixToday();
  const ids = locationIdsForScope(scope);
  const records = await getSalesRecords(scope, today);
  const latest = featuredDate(records, ids, today);
  const oldest = shiftIsoDate(today, -120);

  const requested = typeof params.d === "string" && ISO.test(params.d) ? params.d : null;
  const focus = latest && requested && requested >= oldest && requested <= latest ? requested : latest;

  if (!focus || !latest) {
    return (
      <SalesDashboard
        scope={scope}
        mode={mode}
        lang={lang}
        today={today}
        focus={null}
        day={null}
        previous={null}
        dayChange={null}
        week={null}
        nav={{ prev: null, next: null }}
        latestImportAt={latestImportAt(records, ids)}
      />
    );
  }

  const weekStart = phoenixSunday(focus);
  const weekAnchor = shiftIsoDate(weekStart, 6) < latest ? shiftIsoDate(weekStart, 6) : latest;
  const week = buildWeekSales(records, ids, weekAnchor);
  const day = dayFigures(records, ids, focus);
  const previous = dayFigures(records, ids, shiftIsoDate(focus, -7));

  const step = mode === "day" ? 1 : 7;
  const prevDate = mode === "day" ? shiftIsoDate(focus, -1) : shiftIsoDate(weekStart, -1);
  const nextDate = mode === "day" ? shiftIsoDate(focus, step) : shiftIsoDate(weekStart, 7);
  const href = (d: string) => `/sales?${mode === "day" ? "v=day&" : ""}d=${d}`;

  return (
    <SalesDashboard
      scope={scope}
      mode={mode}
      lang={lang}
      today={today}
      focus={focus}
      day={day}
      previous={previous}
      dayChange={day && previous ? change(day.net, previous.net) : null}
      week={week}
      nav={{
        prev: prevDate >= oldest ? href(prevDate) : null,
        next: nextDate <= latest ? href(nextDate > latest ? latest : nextDate) : null,
      }}
      latestImportAt={latestImportAt(records, ids)}
    />
  );
}
