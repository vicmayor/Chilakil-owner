import { PageHeader } from "@/components/design/page-header";
import { InventoryPermissionsCard } from "@/components/inventory-permissions-card";
import {
  Body,
  delay,
  EmptyCard,
  Footnote,
  PanelHero,
  PanelTile,
  SectionTitle,
  WhiteCard,
} from "@/components/design/c2";
import { SyncHoursButton } from "@/components/sync-hours-button";
import { shiftIsoDate } from "@/lib/dates";
import type { EmployeeHoursLine, EmployeeHoursSegment, EmployeeHoursView, LocationHoursBlock } from "@/lib/employee-hours";
import { money, moneyExact, pct } from "@/lib/format";
import { isCombinedScope, LOCATIONS, type LocationScope } from "@/lib/location";
import { buildTeamNow, hoursMinutes, hoursShort, showLivePulse } from "@/lib/team-now";
import {
  dayOfMonth,
  dict,
  rangeLabel,
  scopeName,
  stampLabel,
  timeLabel,
  weekdayShortName,
  type Dict,
  type Lang,
} from "@/lib/i18n";
import type { TeamHoursStatus } from "@/lib/team-hours-mapper";
import type { InventoryPermissionsResult } from "@/lib/team-inventory-permissions";

/** Equipo (Concepto 2). Read-only: hours come from Chilakil Team. */
export function EmployeeHoursScreen({
  view,
  scope,
  connected,
  lang,
  permissions,
}: {
  view: EmployeeHoursView;
  scope: LocationScope;
  connected: boolean;
  lang: Lang;
  permissions: InventoryPermissionsResult;
}) {
  const t = dict(lang);
  const team = buildTeamNow(view);
  const combined = isCombinedScope(scope);
  const maxHours = 50;

  return (
    <>
      <PageHeader
        title={t.team.title}
        scope={scope}
        hideScopeNote
        actions={connected ? <SyncHoursButton lang={lang} /> : undefined}
      >
        <PanelHero
          label={
            <span className="inline-flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${showLivePulse(team.onShift.length) ? "c2-live bg-good-on-panel" : "bg-panel-3"}`}
                aria-hidden
              />
              {t.team.onShiftNow} · {scopeName(lang, scope)}
            </span>
          }
          value={team.onShift.length}
          format="int"
          note={t.team.workedToday(hoursMinutes(team.minutesToday))}
        />
        <ul className="rounded-[22px] bg-panel-2 px-3.5 py-1">
          {team.onShift.length === 0 ? (
            <li className="py-4 text-center text-sm text-panel-muted">{t.team.nobody}</li>
          ) : (
            team.onShift.map((person, index) => (
              <li
                key={`${person.employeeId}-${person.clockIn}`}
                className="c2-rise flex min-h-[60px] items-center gap-3 border-b border-panel-3 last:border-b-0"
                style={delay(200 + index * 70)}
              >
                <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full bg-chile text-[13px] font-semibold text-ink">
                  {initials(person.name)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium">{person.name}</span>
                  <span className="text-[13px] text-panel-muted">
                    {combined ? `${LOCATIONS[person.locationId].shortName} · ` : ""}
                    {t.team.since(timeLabel(lang, new Date(person.clockIn)))}
                  </span>
                </span>
                <span className="tabular whitespace-nowrap text-[15px] font-semibold">{hoursMinutes(person.minutes)}</span>
              </li>
            ))
          )}
        </ul>
        <div className="grid grid-cols-2 gap-2.5">
          <PanelTile label={t.team.weekHours} value={hoursShort(team.weekHours)} delayMs={420} />
          <PanelTile label={t.team.payEstimate} value={money(team.pay)} delayMs={480} />
        </div>
        {view.latestSyncedAt ? (
          <p className="text-[13px] text-panel-muted">
            {t.common.syncedAt(stampLabel(lang, new Date(view.latestSyncedAt)))}
          </p>
        ) : null}
      </PageHeader>

      <Body>
        <InventoryPermissionsCard result={permissions} scope={scope} lang={lang} />
        {connected ? null : <EmptyCard title={t.team.notConnected} body={t.team.notConnectedBody} />}
        {view.lastError ? (
          <div className="rounded-[22px] bg-card px-4 py-3 text-sm text-danger shadow-[inset_0_0_0_1.5px_#C4321F]">
            {view.lastError}
          </div>
        ) : null}

        {team.missing.map((miss, index) => (
          <div
            key={`${miss.employeeId}-${miss.clockIn}`}
            className="c2-rise flex min-h-[68px] items-center gap-3 rounded-[22px] bg-card px-3.5 shadow-[inset_0_0_0_1.5px_#C4321F]"
            style={delay(120 + index * 60)}
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-danger text-white" aria-hidden>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <circle cx="12" cy="12" r="8.5" />
                <path d="M12 7.5V12l3 2" />
              </svg>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold">{t.team.missingOut(miss.name)}</span>
              <span className="text-[13px] text-danger">
                {t.team.missingOutNote(
                  `${combined ? `${LOCATIONS[miss.locationId].shortName} · ` : ""}${stampLabel(lang, new Date(miss.clockIn))}`,
                )}
              </span>
            </span>
          </div>
        ))}

        {team.periodStart && team.periodEnd ? (
          <>
            <SectionTitle
              action={<span className="text-[13px] text-muted">{rangeLabel(lang, team.periodStart, team.periodEnd)}</span>}
            >
              {t.team.hoursByPerson}
            </SectionTitle>
            <WhiteCard className="flex flex-col gap-3.5 px-4 py-3.5">
              {team.people.map((person, index) => {
                const over = person.hours > 40;
                return (
                  <div
                    key={`${person.locationId}-${person.employeeId}`}
                    className="c2-rise grid grid-cols-[96px_minmax(0,1fr)_56px] items-center gap-3"
                    style={delay(200 + index * 50)}
                  >
                    <span className="truncate text-sm">
                      {shortName(person.name)}
                      {combined ? (
                        <span className="block text-[11px] text-muted">{LOCATIONS[person.locationId].shortName}</span>
                      ) : null}
                    </span>
                    <span className="relative h-2 rounded bg-[#f0f0f0]">
                      <span
                        className={`absolute inset-y-0 left-0 rounded transition-[width] duration-700 ${over ? "bg-danger" : "bg-ink"}`}
                        style={{ width: `${Math.min(100, (person.hours / maxHours) * 100)}%` }}
                      />
                      <span
                        aria-hidden
                        className="absolute -bottom-1 -top-1 w-px bg-ink opacity-35"
                        style={{ left: `${(40 / maxHours) * 100}%` }}
                      />
                    </span>
                    <span className={`tabular whitespace-nowrap text-right text-sm font-semibold ${over ? "text-danger" : ""}`}>
                      {hoursShort(person.hours)}
                    </span>
                  </div>
                );
              })}
              <div className="flex justify-between gap-2 text-xs text-muted">
                <span>{t.team.line40}</span>
                <span className="text-right">
                  {team.people.some((p) => p.hours > 40)
                    ? team.people
                        .filter((p) => p.hours > 40)
                        .map((p) => t.team.overtime(p.name.split(" ")[0], hoursShort(p.hours - 40)))
                        .join(" · ")
                    : t.team.nobodyOver}
                </span>
              </div>
            </WhiteCard>
          </>
        ) : connected ? (
          <EmptyCard title={t.team.noHours} body={t.team.noHoursBody} />
        ) : null}

        {view.periods.map((period) => (
          <section key={`${period.periodStart}|${period.periodEnd}`} className="mt-4 flex flex-col gap-3">
            <SectionTitle
              action={
                <span
                  className={`rounded-full px-2.5 py-[3px] text-xs font-semibold ${
                    period.status === "pending" ? "bg-chile text-ink" : "bg-sage-soft text-sage"
                  }`}
                >
                  {period.status === "pending" ? t.team.pending : t.team.approved}
                </span>
              }
            >
              {t.team.payPeriod} · {rangeLabel(lang, period.periodStart, period.periodEnd)}
            </SectionTitle>
            <Footnote>{t.team.sunSat}</Footnote>
            <div className="grid gap-3 lg:grid-cols-2">
              {period.locations.map((block) => (
                <LocationBlock
                  key={block.locationId}
                  block={block}
                  status={period.status}
                  periodStart={period.periodStart}
                  periodEnd={period.periodEnd}
                  lang={lang}
                />
              ))}
            </div>
          </section>
        ))}

        <Footnote>
          {t.team.payNote} {t.team.readOnly}
        </Footnote>
      </Body>
    </>
  );
}

function LocationBlock({
  block,
  periodStart,
  periodEnd,
  lang,
}: {
  block: LocationHoursBlock;
  status: TeamHoursStatus;
  periodStart: string;
  periodEnd: string;
  lang: Lang;
}) {
  const t = dict(lang).team;
  const place = LOCATIONS[block.locationId];
  return (
    <div className="flex flex-col gap-3">
      <WhiteCard className="p-4">
        <p className="text-xs text-muted">{place.typeLabel === "Restaurant" ? (lang === "en" ? "Restaurant" : "Restaurante") : "Trailer"}</p>
        <h3 className="text-xl font-semibold">{place.shortName}</h3>
        <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-[#f0f0f0] pt-3">
          <Stat label={t.hours} value={hoursShort(block.hours)} />
          <Stat label={t.basePay} value={money(block.grossPayEstimate)} />
          <Stat label={t.laborPct} value={block.laborPct == null ? "—" : pct(block.laborPct)} />
        </dl>
        <p className="mt-3 text-xs text-muted">{squareSalesHint(block, t)}</p>
        <p className="text-xs text-muted">{t.baseNote}</p>
        {block.laborCost !== block.grossPayEstimate ? <p className="mt-1 text-xs text-muted">{t.cashLaborNote}</p> : null}
        <p className="mt-1 text-xs font-medium">{t.approvalBoth}</p>
      </WhiteCard>
      <ul className="flex flex-col gap-3">
        {block.employees.map((employee) => (
          <li key={employee.employeeId}>
            <EmployeeCard employee={employee} periodStart={periodStart} periodEnd={periodEnd} lang={lang} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function EmployeeCard({
  employee,
  periodStart,
  periodEnd,
  lang,
}: {
  employee: EmployeeHoursLine;
  periodStart: string;
  periodEnd: string;
  lang: Lang;
}) {
  const t = dict(lang).team;
  const openCount = employee.openShifts.length || employee.segments.filter((segment) => segment.open).length;
  const openDates = new Set(employee.segments.filter((segment) => segment.open).map((segment) => segment.date));
  const showDays = employee.dateHours.length > 0 || employee.segments.length > 0;
  const showPunches = employee.segments.length > 0 || employee.openShifts.length > 0;
  const punch = (value: string | null) => formatPunch(value, lang);

  return (
    <article className="rounded-[22px] bg-card p-4">
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-chile text-[13px] font-semibold text-ink"
        >
          {initials(employee.employeeName)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold leading-tight">{employee.employeeName}</p>
          <p className="mt-0.5 text-[13px] text-muted">
            {t.rateLine(formatHourCount(employee.hours), moneyExact(employee.hourlyRate))}
          </p>
        </div>
        <p className="tabular shrink-0 text-base font-semibold">{money(employee.cashPaid ?? employee.grossPayEstimate)}</p>
      </div>
      {employee.cashPaid != null ? (
        <p className="mt-2 text-xs text-muted">{t.cashVsEstimate(moneyExact(employee.cashPaid), moneyExact(employee.grossPayEstimate))}</p>
      ) : null}
      <p className="mt-2 text-xs text-muted">{t.ratesApplied(formatRates(employee.appliedHourlyRates))}</p>

      {showDays ? (
        <DayStrip
          periodStart={periodStart}
          periodEnd={periodEnd}
          hoursByDate={new Map(employee.dateHours.map((day) => [day.date, day.hours]))}
          openDates={openDates}
          lang={lang}
        />
      ) : null}

      {openCount > 0 ? (
        <p className="mt-3 inline-flex rounded-full bg-chile px-2.5 py-1 text-xs font-semibold text-ink">
          {t.openShifts(openCount)}
        </p>
      ) : null}

      {showPunches ? (
        <details className="mt-3 rounded-2xl bg-paper px-3">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">{t.punches}</summary>
          <ul className="flex flex-col gap-2 pb-3">
            {employee.segments.map((segment) => (
              <li key={`${segment.shiftId}|${segment.date}`} className="rounded-2xl bg-card px-3 py-2.5 text-xs leading-5 text-muted">
                {segment.open ? (
                  <>
                    <p className="font-semibold text-ink">{t.openShift}</p>
                    <p>
                      {shortDate(lang, segment.date)} · {punch(segment.clockIn)} · {t.notCounted}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-semibold text-ink">{shortDate(lang, segment.date)}</p>
                    <p>
                      {punch(segment.clockIn)}–{punch(segment.clockOut)} · {formatHourCount(segment.hours)} h
                      {segment.breaks.length > 0
                        ? ` · ${t.breakAt(segment.breaks.map((brk) => `${punch(brk.start)}–${punch(brk.end)}`).join(", "))}`
                        : ""}
                    </p>
                  </>
                )}
                {breakNote(segment, t) ? <p>{breakNote(segment, t)}</p> : null}
              </li>
            ))}
          </ul>
          {employee.openShifts.length > 0 ? (
            <div className="pb-3">
              <p className="text-xs font-semibold">{t.openShift}</p>
              <ul className="mt-1 flex flex-col gap-1">
                {employee.openShifts.map((shift) => (
                  <li key={shift.shiftId} className="text-xs text-muted">
                    {shift.shiftId} · {t.clockInAt(punch(shift.clockIn))} · {t.notCounted}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </details>
      ) : null}
    </article>
  );
}

function DayStrip({
  periodStart,
  periodEnd,
  hoursByDate,
  openDates,
  lang,
}: {
  periodStart: string;
  periodEnd: string;
  hoursByDate: Map<string, number>;
  openDates: Set<string>;
  lang: Lang;
}) {
  const t = dict(lang).team;
  const dates = periodDates(periodStart, periodEnd);
  return (
    <div className="mt-3 rounded-2xl bg-paper p-1.5" role="list" aria-label={t.hoursByDay}>
      <div className="grid grid-cols-7 gap-1">
        {dates.map((date) => {
          const hours = hoursByDate.get(date) ?? 0;
          const open = openDates.has(date);
          return (
            <div
              key={date}
              role="listitem"
              aria-label={`${shortDate(lang, date)}, ${hours > 0 ? `${formatHourCount(hours)} h` : t.noHoursDay}${open ? `, ${t.openShift}` : ""}`}
              className={`rounded-xl px-0.5 py-1.5 text-center ${open ? "bg-chile" : "bg-card"}`}
            >
              <p className="text-[10px] font-semibold uppercase text-muted">{weekdayShortName(lang, date).slice(0, 2)}</p>
              <p className="text-[10px] text-muted">{dayOfMonth(date)}</p>
              <p className={`tabular text-[11px] font-semibold leading-tight ${hours > 0 ? "text-ink" : "text-muted"}`}>
                {hours > 0 ? compactHours(hours) : "—"}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="tabular mt-0.5 text-base font-semibold">{value}</dd>
    </div>
  );
}

function squareSalesHint(block: LocationHoursBlock, t: Dict["team"]): string {
  if (block.squareSales <= 0) return t.noSquare;
  const coverage =
    block.salesDaysOnFile === block.periodDays ? t.daysAll(block.periodDays) : t.daysSome(block.salesDaysOnFile, block.periodDays);
  return t.squareHint(money(block.squareSales), coverage);
}

/** Same rules as unpaidBreakNote in lib/employee-hours, translated. */
function breakNote(
  segment: Pick<EmployeeHoursSegment, "unpaidBreakMinutes" | "breakTimesRecorded">,
  t: Dict["team"],
): string | null {
  if (!segment.breakTimesRecorded) {
    return segment.unpaidBreakMinutes > 0
      ? `${t.unpaidBreak(segment.unpaidBreakMinutes)} ${t.breaksNotRecorded}`
      : t.breaksNotRecorded;
  }
  return segment.unpaidBreakMinutes > 0 ? t.unpaidBreak(segment.unpaidBreakMinutes) : null;
}

function formatHourCount(hours: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(hours);
}

function compactHours(hours: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(hours);
}

function formatRates(rates: number[]): string {
  if (rates.length === 0) return "—";
  return rates.map((rate) => moneyExact(rate)).join(", ");
}

function formatPunch(value: string | null, lang: Lang): string {
  if (!value) return "—";
  if (/^\d{2}:\d{2}/.test(value) && !value.includes("T")) return value.slice(0, 5);
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return timeLabel(lang, parsed);
}

function shortDate(lang: Lang, iso: string): string {
  return `${weekdayShortName(lang, iso)} ${dayOfMonth(iso)}`;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

/** "Rosa Martínez" → "Rosa M." */
function shortName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return name;
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

function periodDates(start: string, end: string): string[] {
  const dates: string[] = [];
  let cursor = start;
  while (cursor <= end && dates.length < 14) {
    dates.push(cursor);
    cursor = shiftIsoDate(cursor, 1);
  }
  return dates;
}
