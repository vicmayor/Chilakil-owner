import Image from "next/image";
import Link from "next/link";
import { Bell } from "lucide-react";
import { getLocationScope } from "@/lib/scope";
import { getAlerts, getDashboardData } from "@/lib/metrics";
import { getSalesRecords } from "@/lib/sales";
import { loadEmployeeHoursView } from "@/lib/employee-hours";
import { loadInventoryWatch } from "@/lib/team-inventory-load";
import { buildHomeSales, LABOR_TARGET, laborShare } from "@/lib/owner-views";
import { localizeAlert } from "@/lib/alert-i18n";
import { homeSuggestionRows } from "@/lib/inventory-suggestion-copy";
import { loadInventorySuggestions } from "@/lib/inventory-suggestion-load";
import { buildTeamNow } from "@/lib/team-now";
import { phoenixToday, shiftIsoDate, BUSINESS_TZ } from "@/lib/dates";
import { money, moneyExact, pct } from "@/lib/format";
import { isCombinedScope, locationIdsForScope, LOCATIONS, type LocationId } from "@/lib/location";
import { dict, longDayLabel, scopeName, stampLabel, weekdayName, type Lang } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/design/page-header";
import { FaceIdOffer } from "@/components/face-id-offer";
import {
  Body,
  delay,
  Dot,
  EmptyCard,
  Footnote,
  ListCard,
  ListRow,
  PanelBars,
  PanelHero,
  PanelTile,
  RoundBadge,
  SectionLink,
  SectionTitle,
  SplitLine,
  WhiteCard,
} from "@/components/design/c2";

import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  return { title: dict(await getLang()).home.title };
}

const ABBR: Record<Lang, Record<string, string>> = {
  es: { in_store: "EL", doordash: "DD", ubereats: "UE", grubhub: "GH" },
  en: { in_store: "IS", doordash: "DD", ubereats: "UE", grubhub: "GH" },
};

const SEVERITY_COLOR: Record<string, string> = {
  critical: "#C4321F",
  warning: "#D99A00",
  info: "#6B6B6B",
};

export default async function DashboardPage() {
  const session = await requireSession();
  const scope = await getLocationScope();
  const lang = await getLang();
  const t = dict(lang);
  const today = phoenixToday();
  const ids = locationIdsForScope(scope);
  const combined = isCombinedScope(scope);

  const [records, hoursView, inventory, passkeys, inbox] = await Promise.all([
    getSalesRecords(scope, today),
    loadEmployeeHoursView(scope),
    loadInventoryWatch(scope),
    prisma.passkey.count({ where: { userId: session.id } }),
    prisma.customerMessage.count({
      where: {
        locationId: { in: ids },
        status: { in: ["pending_approval", "new"] },
        requiresOwnerApproval: true,
      },
    }),
  ]);
  const home = buildHomeSales(records, ids, today);
  const date = home.date ?? today;
  const [ops, alerts, suggestions] = await Promise.all([
    getDashboardData(scope, date),
    getAlerts(scope, date),
    loadInventorySuggestions(scope),
  ]);
  const team = buildTeamNow(hoursView);

  const dayWord =
    date === today
      ? t.home.today
      : date === shiftIsoDate(today, -1)
        ? t.home.yesterday
        : `${lang === "en" ? "on " : ""}${longDayLabel(lang, date)}`;
  const dayShort = date === today ? t.home.today : date === shiftIsoDate(today, -1) ? t.home.yesterday : longDayLabel(lang, date);
  const day = home.day;

  const labor = ops.locations.reduce((sum, m) => sum + m.labor, 0);
  const laborTarget = LABOR_TARGET;
  const share = day ? laborShare(labor, day.net) : null;
  const over = share != null && share > laborTarget;

  const firstName = session.name.trim().split(/\s+/)[0] || session.name;
  const hour = Number(
    new Intl.DateTimeFormat("en-US", { timeZone: BUSINESS_TZ, hour: "numeric", hour12: false }).format(new Date()),
  );
  const part = hour < 12 ? "morning" : hour < 19 ? "afternoon" : "evening";

  const reviewRows: Array<{ key: string; color: string; title: string; note: string; href?: string }> = [
    ...team.missing.map((m) => ({
      key: `out-${m.employeeId}-${m.clockIn}`,
      color: "#C4321F",
      title: t.home.missingClockOut(m.name),
      note: `${LOCATIONS[m.locationId].shortName} · ${stampLabel(lang, new Date(m.clockIn))}`,
      href: "/employees",
    })),
    ...inventory.map((row) => ({
      key: `inv-${row.locationId}`,
      color: row.out > 0 ? "#C4321F" : "#D99A00",
      title: t.stock.title(LOCATIONS[row.locationId].shortName),
      note: t.stock.note(row.out, row.low),
      href: "/inventory",
    })),
    ...alerts
      .filter((alert) => alert.type !== "inventory_runout")
      .map((alert) => ({ alert, text: localizeAlert(lang, alert) }))
      .map(({ alert, text }) => ({
      key: alert.id,
      color: SEVERITY_COLOR[alert.severity] ?? "#D99A00",
      title: text.title,
      note: `${LOCATIONS[alert.locationId as LocationId]?.shortName ?? alert.locationId} · ${text.body}`,
      href: alert.href ?? undefined,
    })),
  ];

  const shiftNote = combined
    ? ids
        .map((id) => `${LOCATIONS[id].shortName} ${team.onShift.filter((p) => p.locationId === id).length}`)
        .join(" · ")
    : listNames(
        team.onShift.map((p) => p.name.split(" ")[0]),
        lang,
      );

  return (
    <>
      <PageHeader
        scope={scope}
        hideScopeNote
        top={
          <div className="flex items-center gap-3">
            <Image
              src="/icon-192.png"
              alt="Chilakil To Go"
              width={44}
              height={44}
              className="h-11 w-11 rounded-full object-cover"
              priority
            />
            <span className="flex-1 text-[15px] text-panel-text">{t.home.greeting(part, firstName)}</span>
            <Link
              href="/messages"
              aria-label={t.home.notifications(inbox)}
              className="c2-tap relative grid h-11 w-11 place-items-center rounded-full bg-[#2a2a2a]"
            >
              <Bell size={20} strokeWidth={1.8} aria-hidden />
              {inbox > 0 ? (
                <span className="c2-live absolute right-3 top-[11px] h-2 w-2 rounded-full bg-chile" aria-hidden />
              ) : null}
            </Link>
          </div>
        }
      >
        {day ? (
          <>
            <PanelHero
              label={`${t.home.netSalesOf(dayWord)} · ${scopeName(lang, scope)}`}
              value={day.net}
              change={home.change}
              changeLabel={home.previous ? t.common.vsLastWeekday(weekdayName(lang, home.previous.date)) : undefined}
            />
            {combined ? (
              <SplitLine
                parts={day.byLocation.map((part) => ({
                  label: LOCATIONS[part.locationId].shortName,
                  value: part.net == null ? "—" : money(part.net),
                }))}
              />
            ) : null}
            <div>
              <div className="mb-2.5 flex justify-between text-[13px] text-panel-muted">
                <span>{t.home.last7}</span>
                <span className="tabular">{money(home.last7Total)}</span>
              </div>
              <PanelBars
                label={t.home.chartLabel}
                highlight={date}
                bars={home.last7.map((bar) => ({
                  key: bar.date,
                  label: t.weekdaysShort[weekdayIndex(bar.date)],
                  value: bar.net,
                }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <PanelTile
                label={t.home.avgTicket}
                value={day.orders > 0 ? moneyExact(day.net / day.orders) : "—"}
                note={t.home.netPerOrder}
                delayMs={380}
              />
              <PanelTile
                label={t.home.orders}
                value={day.orders.toLocaleString("en-US")}
                note={
                  day.newCustomers != null && day.returningCustomers != null
                    ? t.home.customers(day.newCustomers + day.returningCustomers, day.newCustomers)
                    : t.home.customersUnknown
                }
                delayMs={450}
              />
            </div>
          </>
        ) : (
          <p className="py-6 text-center text-sm text-panel-muted">{t.home.noSales}</p>
        )}
      </PageHeader>

      <Body>
        <Link
          href="/employees"
          className="c2-tap c2-rise flex min-h-16 items-center gap-3 rounded-[22px] bg-card px-4"
          style={delay(120)}
        >
          <Dot color={team.onShift.length ? "#1A7F37" : "#C8C8C8"} live={team.onShift.length > 0} />
          <span className="flex-1 text-[15px]">
            <b className="font-semibold">
              {team.onShift.length ? t.home.onShiftNow(team.onShift.length) : t.home.nobodyOnShift}
            </b>
            {team.onShift.length ? <span className="block text-[13px] text-muted">{shiftNote}</span> : null}
          </span>
          <span className="text-muted" aria-hidden>
            ›
          </span>
        </Link>

        {day ? (
          <WhiteCard className="p-4" delayMs={200}>
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-base font-semibold">{t.home.laborTitle(dayShort)}</h2>
              {share != null ? (
                <span
                  className={`shrink-0 rounded-full px-2.5 py-[3px] text-xs font-semibold ${
                    over ? "bg-danger-soft text-danger" : "bg-sage-soft text-sage"
                  }`}
                >
                  {over ? t.home.overTarget : t.home.withinTarget}
                </span>
              ) : null}
            </div>
            <div className="mt-3 grid grid-cols-3">
              <div>
                <div className="text-xs text-muted">{t.home.net}</div>
                <div className="tabular text-lg font-semibold">{money(day.net)}</div>
              </div>
              <div className="border-l border-[#f0f0f0] pl-3">
                <div className="text-xs text-muted">{t.home.payroll}</div>
                <div className="tabular text-lg font-semibold">{labor > 0 ? money(labor) : "—"}</div>
              </div>
              <div className="border-l border-[#f0f0f0] pl-3">
                <div className="text-xs text-muted">{t.home.laborPct}</div>
                <div className={`tabular text-lg font-semibold ${share == null ? "" : over ? "text-danger" : "text-sage"}`}>
                  {share == null ? "—" : pct(share)}
                </div>
              </div>
            </div>
            <div className="relative mt-3.5 h-2 rounded bg-[#f0f0f0]">
              <span
                className={`absolute inset-y-0 left-0 rounded transition-[width] duration-700 ${over ? "bg-danger" : "bg-ink"}`}
                style={{ width: `${Math.min(100, ((share ?? 0) / 0.5) * 100)}%` }}
              />
              <span
                className="absolute -bottom-[5px] -top-[5px] w-0.5 rounded-sm bg-ink"
                style={{ left: `${Math.min(100, (laborTarget / 0.5) * 100)}%` }}
                aria-hidden
              />
            </div>
            <div className="mt-1.5 flex justify-between gap-2 text-xs text-muted">
              <span>{labor > 0 ? t.home.laborFormula : t.home.noLabor}</span>
              <span className="shrink-0">{t.home.target(pct(laborTarget, 0))}</span>
            </div>
          </WhiteCard>
        ) : null}

        {day && day.channels.length > 0 ? (
          <>
            <SectionTitle action={<SectionLink href="/sales">{t.common.viewSales}</SectionLink>}>
              {t.home.byChannel}
            </SectionTitle>
            <ListCard>
              {day.channels.map((line, index) => (
                <ListRow
                  key={line.channel}
                  index={index}
                  leading={<RoundBadge on={index === 0}>{ABBR[lang][line.channel]}</RoundBadge>}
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

        <SectionTitle>{t.home.toReview}</SectionTitle>
        {reviewRows.length === 0 && homeSuggestionRows(suggestions.locations, lang).length === 0 ? (
          <EmptyCard title={t.home.nothingToReview} />
        ) : (
          <ListCard>
            {[...homeSuggestionRows(suggestions.locations, lang), ...reviewRows.slice(0, 4)].map((row, index) => (
              <ListRow
                key={row.key}
                index={index}
                href={row.href}
                chevron={Boolean(row.href)}
                leading={<Dot color={row.color} />}
                title={row.title}
                subtitle={row.note}
              />
            ))}
          </ListCard>
        )}

        <FaceIdOffer enabled={passkeys > 0} lang={lang} />

        <Footnote>
          {home.latestImportAt ? t.common.syncedAt(stampLabel(lang, new Date(home.latestImportAt))) : null}
          {day?.sample ? ` · ${t.common.sample}` : ""}
        </Footnote>
      </Body>
    </>
  );
}

function weekdayIndex(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function listNames(names: string[], lang: Lang): string {
  if (names.length <= 1) return names.join("");
  const and = lang === "en" ? " and " : " y ";
  return `${names.slice(0, -1).join(", ")}${and}${names[names.length - 1]}`;
}
