import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/design/page-header";
import {
  Body,
  EmptyCard,
  Footnote,
  ListCard,
  ListRow,
  PanelBars,
  PanelHero,
  PanelTile,
  SectionTitle,
  SplitLine,
  WhiteCard,
  formatChange,
} from "@/components/design/c2";
import { money, moneyExact } from "@/lib/format";
import { isCombinedScope, LOCATIONS, type LocationScope } from "@/lib/location";
import type { DayFigures, WeekSales } from "@/lib/owner-views";
import {
  dayOfMonth,
  dict,
  longDayLabel,
  rangeLabel,
  scopeName,
  stampLabel,
  weekdayName,
  weekdayShortName,
  type Lang,
} from "@/lib/i18n";

export type SalesMode = "week" | "day";

export function SalesDashboard({
  week,
  day,
  previous,
  dayChange,
  focus,
  nav,
  latestImportAt,
  scope,
  mode,
  lang,
  today,
}: {
  week: WeekSales | null;
  day: DayFigures | null;
  previous: DayFigures | null;
  dayChange: number | null;
  focus: string | null;
  nav: { prev: string | null; next: string | null };
  latestImportAt: string | null;
  scope: LocationScope;
  mode: SalesMode;
  lang: Lang;
  today: string;
}) {
  const t = dict(lang);
  const combined = isCombinedScope(scope);
  const isWeek = mode === "week";
  const dayQuery = focus ? `&d=${focus}` : "";
  const weekQuery = focus ? `?d=${focus}` : "";

  const toggle = (
    <div role="group" aria-label={t.sales.period} className="flex rounded-full bg-panel-2 p-[3px]">
      {(["week", "day"] as const).map((id) => {
        const on = mode === id;
        return (
          <Link
            key={id}
            href={id === "week" ? `/sales${weekQuery}` : `/sales?v=day${dayQuery}`}
            aria-current={on ? "true" : undefined}
            scroll={false}
            className={`flex min-h-9 items-center rounded-full px-3.5 text-[13px] transition-colors duration-200 ${
              on ? "bg-card font-semibold text-ink" : "font-medium text-panel-text"
            }`}
          >
            {id === "week" ? t.sales.week : t.sales.day}
          </Link>
        );
      })}
    </div>
  );

  return (
    <>
      <PageHeader title={t.sales.title} scope={scope} actions={toggle} hideScopeNote>
        {!week || !focus ? (
          <p className="py-6 text-center text-sm text-panel-muted">{t.sales.noSales}</p>
        ) : (
          <>
            <PeriodNav
              lang={lang}
              prev={nav.prev}
              next={nav.next}
              label={isWeek ? t.sales.weekRange(rangeLabel(lang, week.start, week.end)) : capital(dayLabel(lang, focus, today))}
            />
            {isWeek ? (
              <PanelHero
                label={`${t.sales.netSales} · ${scopeName(lang, scope)}`}
                value={week.net}
                change={week.change}
                changeLabel={t.common.vsPrevWeek}
              />
            ) : (
              <PanelHero
                label={`${t.sales.netSales} · ${scopeName(lang, scope)}`}
                value={day?.net ?? null}
                change={dayChange}
                changeLabel={previous ? t.common.vsLastWeekday(weekdayName(lang, previous.date)) : undefined}
              />
            )}
            {combined ? (
              <SplitLine
                parts={(isWeek ? week.byLocation : day?.byLocation ?? []).map((part) => ({
                  label: LOCATIONS[part.locationId].shortName,
                  value: part.net == null ? "—" : money(part.net),
                }))}
              />
            ) : null}
            <PanelBars
              label={
                week.bestDate
                  ? `${t.sales.weekChart}. ${t.sales.best(weekdayName(lang, week.bestDate))}`
                  : t.sales.weekChart
              }
              height={100}
              showValues
              highlight={isWeek ? week.bestDate : focus}
              bars={week.bars.map((bar, index) => ({
                key: bar.date,
                label: t.weekdaysShort[index],
                value: bar.net,
                valueLabel: bar.net == null ? "" : `${(bar.net / 1000).toFixed(1)}k`,
              }))}
            />
            <div className="grid grid-cols-3 gap-2">
              {isWeek ? (
                <>
                  <PanelTile small label={t.sales.orders} value={week.orders.toLocaleString("en-US")} delayMs={380} />
                  <PanelTile
                    small
                    label={t.sales.avgTicket}
                    value={week.averageTicket == null ? "—" : moneyExact(week.averageTicket)}
                    delayMs={440}
                  />
                  <PanelTile
                    small
                    label={t.sales.bestDay}
                    value={week.bestDate ? capital(weekdayName(lang, week.bestDate)) : "—"}
                    delayMs={500}
                  />
                </>
              ) : day ? (
                <>
                  <PanelTile small label={t.sales.orders} value={day.orders.toLocaleString("en-US")} delayMs={380} />
                  <PanelTile
                    small
                    label={t.sales.avgTicket}
                    value={day.orders > 0 ? moneyExact(day.net / day.orders) : "—"}
                    delayMs={440}
                  />
                  <PanelTile small label={t.sales.gross} value={money(day.gross)} delayMs={500} />
                </>
              ) : null}
            </div>
          </>
        )}
      </PageHeader>

      <Body>
        {!week || !focus ? (
          <EmptyCard title={t.sales.noSales} body={t.sales.noSalesBody} />
        ) : !isWeek && !day ? (
          <EmptyCard title={t.sales.noDay} />
        ) : (
          <>
            <Customers
              lang={lang}
              fresh={isWeek ? week.newCustomers : (day?.newCustomers ?? null)}
              returning={isWeek ? week.returningCustomers : (day?.returningCustomers ?? null)}
              identified={isWeek ? week.identifiedCustomers : (day?.identifiedCustomers ?? null)}
            />
            {isWeek ? (
              <>
                <SectionTitle>{t.sales.byDay}</SectionTitle>
                <ListCard>
                  {week.days.map((row, index) => (
                    <ListRow
                      key={row.date}
                      index={index}
                      href={`/sales?v=day&d=${row.date}`}
                      minHeight={66}
                      leading={
                        <span
                          className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-full text-ink ${
                            index === 0 ? "bg-chile" : "bg-paper"
                          }`}
                        >
                          <span className="text-[15px] font-semibold leading-none">{dayOfMonth(row.date)}</span>
                          <span className="text-[10px]">{weekdayShortName(lang, row.date)}</span>
                        </span>
                      }
                      title={<span className="tabular font-semibold">{money(row.day.net)}</span>}
                      subtitle={`${row.day.orders} ${t.common.orders}${
                        row.day.orders > 0 ? ` · ${t.sales.perTicket(moneyExact(row.day.net / row.day.orders))}` : ""
                      }`}
                      trailing={
                        row.change == null ? null : (
                          <span
                            className={`tabular whitespace-nowrap text-sm font-semibold ${
                              row.change >= 0 ? "text-sage" : "text-danger"
                            }`}
                          >
                            {formatChange(row.change)}
                          </span>
                        )
                      }
                    />
                  ))}
                </ListCard>
              </>
            ) : day ? (
              <DayDetail day={day} lang={lang} />
            ) : null}
          </>
        )}
        <Footnote>
          {latestImportAt ? t.common.syncedAt(stampLabel(lang, new Date(latestImportAt))) : null}
          {day?.sample ? ` · ${t.common.sample}` : ""}
        </Footnote>
      </Body>
    </>
  );
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function PeriodNav({
  lang,
  prev,
  next,
  label,
}: {
  lang: Lang;
  prev: string | null;
  next: string | null;
  label: string;
}) {
  const t = dict(lang).sales;
  const cls = "c2-tap grid h-11 w-11 place-items-center rounded-full bg-panel-2";
  return (
    <div className="-mt-1 flex items-center justify-between gap-2">
      {prev ? (
        <Link href={prev} scroll={false} aria-label={t.previous} className={cls}>
          <ChevronLeft size={18} aria-hidden />
        </Link>
      ) : (
        <span className={`${cls} opacity-30`} aria-hidden>
          <ChevronLeft size={18} />
        </span>
      )}
      <span className="text-center text-sm font-medium text-panel-text">{label}</span>
      {next ? (
        <Link href={next} scroll={false} aria-label={t.next} className={cls}>
          <ChevronRight size={18} aria-hidden />
        </Link>
      ) : (
        <span className={`${cls} opacity-30`} aria-hidden>
          <ChevronRight size={18} />
        </span>
      )}
    </div>
  );
}

function Customers({
  lang,
  fresh,
  returning,
  identified,
}: {
  lang: Lang;
  fresh: number | null;
  returning: number | null;
  identified: number | null;
}) {
  const t = dict(lang).sales;
  const known = fresh != null && returning != null;
  return (
    <WhiteCard className="flex flex-col gap-2.5 p-4" delayMs={120}>
      <div className="flex items-baseline justify-between">
        <h2 className="text-base font-semibold">{t.customers}</h2>
        {identified != null ? (
          <span className="tabular text-[13px] text-muted">{t.identified(identified.toLocaleString("en-US"))}</span>
        ) : null}
      </div>
      {known ? (
        <>
          <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-[5px]">
            <div className="bg-chile transition-[flex] duration-500" style={{ flex: Math.max(fresh, 0.001) }} />
            <div className="bg-ink transition-[flex] duration-500" style={{ flex: Math.max(returning, 0.001) }} />
          </div>
          <div className="flex justify-between text-sm">
            <span>
              <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-chile" aria-hidden />
              <b className="tabular font-semibold">{fresh}</b> {t.newC}
            </span>
            <span>
              <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-ink" aria-hidden />
              <b className="tabular font-semibold">{returning}</b> {t.returning}
            </span>
          </div>
        </>
      ) : (
        <p className="text-sm text-muted">{t.noCustomerData}</p>
      )}
    </WhiteCard>
  );
}

function DayDetail({ day, lang }: { day: DayFigures; lang: Lang }) {
  const t = dict(lang);
  const rows: Array<[string, string]> = [
    [t.sales.gross, money(day.gross)],
    [t.sales.discounts, money(day.discounts)],
    [t.sales.refunds, money(day.refunds)],
    [t.sales.tips, money(day.tips)],
    [t.sales.tax, day.tax == null ? "—" : money(day.tax)],
  ];
  return (
    <>
      <SectionTitle>{t.sales.dayDetail}</SectionTitle>
      <WhiteCard className="px-4 py-1" delayMs={160}>
        <dl>
          {rows.map(([label, value]) => (
            <div key={label} className="flex min-h-12 items-center justify-between border-b border-[#f0f0f0] last:border-b-0">
              <dt className="text-[15px]">{label}</dt>
              <dd className="tabular text-[15px] font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </WhiteCard>
      <Footnote>{t.sales.tipsTaxNote}</Footnote>
      {day.channels.length > 0 ? (
        <>
          <SectionTitle>{t.home.byChannel}</SectionTitle>
          <ListCard>
            {day.channels.map((line, index) => (
              <ListRow
                key={line.channel}
                index={index}
                title={t.channels[line.channel]}
                subtitle={line.orders == null ? undefined : `${line.orders} ${t.common.orders}`}
                trailing={
                  <span className="text-right">
                    <span className="tabular block text-[15px] font-semibold">{money(line.gross)}</span>
                    <span className="tabular text-[13px] text-muted">{Math.round(line.share * 100)}%</span>
                  </span>
                }
              />
            ))}
          </ListCard>
        </>
      ) : null}
    </>
  );
}

function dayLabel(lang: Lang, date: string, today: string): string {
  const t = dict(lang).home;
  if (date === today) return lang === "en" ? "Today" : "Hoy";
  const y = new Date(`${today}T12:00:00Z`);
  y.setUTCDate(y.getUTCDate() - 1);
  if (date === y.toISOString().slice(0, 10)) return `${t.yesterday}, ${longDayLabel(lang, date)}`;
  return longDayLabel(lang, date);
}
