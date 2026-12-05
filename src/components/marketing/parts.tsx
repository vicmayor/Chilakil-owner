import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight, Lock } from "lucide-react";
import { delay } from "@/components/design/c2";
import { dict, type Lang } from "@/lib/i18n";
import { LOCATIONS, type LocationId } from "@/lib/location";
import { money, moneyExact, number } from "@/lib/format";
import {
  AD_PLATFORM_NAMES,
  costPerResult,
  ctr,
  type AdCampaignData,
  type AdPeriod,
  type AdPlatform,
  type AdTotals,
  type DailyPoint,
  type PlatformPart,
} from "@/lib/ads";

/** Marketing pieces in the Concepto 2 style. Server components. */

function locale(lang: Lang) {
  return lang === "en" ? "en-US" : "es-MX";
}

function noon(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
}

/** "5 nov – 4 dic" / "Nov 5 – Dec 4". */
export function periodText(lang: Lang, start: string, end: string): string {
  const fmt = new Intl.DateTimeFormat(locale(lang), { day: "numeric", month: "short", timeZone: "UTC" });
  return `${fmt.format(noon(start)).replace(/\./g, "")} – ${fmt.format(noon(end)).replace(/\./g, "")}`;
}

export function monthText(lang: Lang, month: string): string {
  return new Intl.DateTimeFormat(locale(lang), { month: "long", year: "numeric", timeZone: "UTC" }).format(noon(`${month}-15`));
}

export function placeName(lang: Lang, locationId: LocationId | null): string {
  return locationId ? LOCATIONS[locationId].shortName : dict(lang).marketing.noLocation;
}

/** Cost per click / per result keep cents; every other amount is whole dollars. */
export function unitCost(value: number | null): string {
  return value == null ? "—" : moneyExact(value);
}

export function rate(value: number | null): string {
  return value == null ? "—" : `${(value * 100).toFixed(2)}%`;
}

export function query(base: string, params: Record<string, string | undefined>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) sp.set(key, value);
  const s = sp.toString();
  return s ? `${base}?${s}` : base;
}

export function periodParams(period: AdPeriod): Record<string, string | undefined> {
  return period.kind === "custom"
    ? { p: "custom", from: period.start, to: period.end }
    : { p: period.kind === "30" ? undefined : period.kind };
}

/**
 * 7 días / 30 días / Mes / Personalizado. Links, so it works without JavaScript.
 * Personalizado opens a small GET form with two dates.
 */
export function PeriodTabs({
  lang,
  period,
  base,
  keep = {},
  customOpen,
}: {
  lang: Lang;
  period: AdPeriod;
  base: string;
  keep?: Record<string, string | undefined>;
  customOpen: boolean;
}) {
  const t = dict(lang).marketing;
  const tabs: [AdPeriod["kind"], string, string][] = [
    ["7", t.d7, query(base, { ...keep, p: "7" })],
    ["30", t.d30, query(base, { ...keep })],
    ["month", t.month, query(base, { ...keep, p: "month" })],
    ["custom", t.custom, query(base, { ...keep, p: "custom" })],
  ];
  return (
    <div className="flex flex-col gap-3">
      <nav aria-label={t.periodLabel} className="grid grid-cols-[0.9fr_1fr_0.8fr_1.4fr] rounded-full bg-panel-2 p-[3px]">
        {tabs.map(([kind, label, href]) => {
          const on = period.kind === kind || (kind === "custom" && customOpen);
          return (
            <Link
              key={kind}
              href={href}
              aria-current={on ? "page" : undefined}
              scroll={false}
              className={`c2-tap inline-flex min-h-[38px] items-center justify-center whitespace-nowrap rounded-full px-1.5 text-[12.5px] transition-colors duration-200 ${
                on ? "bg-chile font-semibold text-ink" : "font-medium text-panel-text"
              }`}
            >
              {label}
            </Link>
          );
        })}
      </nav>
      {customOpen ? (
        <form method="get" action={base} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
          {Object.entries(keep).map(([key, value]) => (value ? <input key={key} type="hidden" name={key} value={value} /> : null))}
          <input type="hidden" name="p" value="custom" />
          <label className="flex flex-col gap-1 text-xs text-panel-muted">
            {t.from}
            <input
              type="date"
              name="from"
              defaultValue={period.kind === "custom" ? period.start : undefined}
              required
              className="rounded-[14px] bg-panel-2 px-3 text-sm text-white [color-scheme:dark]"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-panel-muted">
            {t.to}
            <input
              type="date"
              name="to"
              defaultValue={period.kind === "custom" ? period.end : undefined}
              required
              className="rounded-[14px] bg-panel-2 px-3 text-sm text-white [color-scheme:dark]"
            />
          </label>
          <button type="submit" className="c2-tap rounded-full bg-chile px-4 text-sm font-semibold text-ink">
            {t.apply}
          </button>
        </form>
      ) : null}
    </div>
  );
}

/**
 * Change against the previous period. `better` says which direction is good:
 * "up" (results, clicks), "down" (costs) or "neutral" (spend is neither).
 */
export function Delta({
  change,
  better,
  lang,
  onPanel = false,
}: {
  change: number | null;
  better: "up" | "down" | "neutral";
  lang: Lang;
  onPanel?: boolean;
}) {
  const t = dict(lang).marketing;
  const muted = onPanel ? "text-panel-muted" : "text-muted";
  if (change == null) return <span className={`text-xs font-semibold ${muted}`}>{t.noPrev}</span>;
  if (Math.abs(change) < 0.005) return <span className={`text-xs font-semibold ${muted}`}>{t.same}</span>;
  const up = change > 0;
  const good = better === "neutral" ? null : better === "up" ? up : !up;
  const tone =
    good == null ? muted : good ? (onPanel ? "text-good-on-panel" : "text-sage") : onPanel ? "text-bad-on-panel" : "text-danger";
  return (
    <span className={`tabular inline-flex items-center gap-0.5 text-xs font-semibold ${tone}`}>
      <span aria-hidden>{up ? "▲" : "▼"}</span>
      <span className="sr-only">{up ? "+" : "−"}</span>
      {Math.abs(change * 100).toFixed(0)}%
    </span>
  );
}

export function PlatformDot({ platform, onPanel = false }: { platform: AdPlatform; onPanel?: boolean }) {
  const ink = onPanel ? "#ffffff" : "#111111";
  const style =
    platform === "meta"
      ? { background: ink }
      : platform === "google"
        ? { background: "#9a9a9a" }
        : { boxShadow: `inset 0 0 0 2px ${ink}` };
  return <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={style} />;
}

export function LocationTag({ lang, locationId, onPanel = false }: { lang: Lang; locationId: LocationId | null; onPanel?: boolean }) {
  if (!locationId) {
    return (
      <span className="inline-flex items-center rounded-full px-2 py-[2px] text-[11px] font-semibold text-muted outline-[1.5px] outline-offset-[-1.5px] outline-[#d9d9d9] [outline-style:dashed]">
        {dict(lang).marketing.noLocation}
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-[2px] text-[11px] font-semibold ${
        onPanel ? "bg-panel-3 text-white" : "bg-paper text-ink"
      }`}
    >
      {LOCATIONS[locationId].shortName}
    </span>
  );
}

export function StatusBadge({ lang, status, onPanel = false }: { lang: Lang; status: "active" | "paused"; onPanel?: boolean }) {
  const t = dict(lang).marketing;
  const tone =
    status === "active"
      ? onPanel
        ? "bg-[#14301f] text-good-on-panel"
        : "bg-sage-soft text-sage"
      : onPanel
        ? "bg-panel-3 text-panel-soft"
        : "bg-paper text-muted";
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-[2px] text-[11px] font-semibold ${tone}`}>
      {status === "active" ? t.active : t.paused}
    </span>
  );
}

export function ExampleBadge({ lang, kind = "example", onPanel = false }: { lang: Lang; kind?: "example" | "sample"; onPanel?: boolean }) {
  const t = dict(lang).marketing;
  if (kind === "sample") {
    return (
      <span className="inline-flex items-center rounded-full px-2 py-[2px] text-[11px] font-semibold text-muted ring-[1.5px] ring-inset ring-[#d9d9d9]">
        {t.sample}
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-[2px] text-[11px] font-semibold ${
        onPanel ? "bg-[#3a2e10] text-[#ffd47a]" : "bg-warn-soft text-warn"
      }`}
    >
      {t.example}
    </span>
  );
}

/** Spend bars (black) and results line (yellow), one point per day. */
export function SpendResultsChart({ points, lang }: { points: DailyPoint[]; lang: Lang }) {
  const t = dict(lang).marketing;
  const W = 330;
  const H = 150;
  const n = Math.max(1, points.length);
  const slot = W / n;
  const bw = Math.max(2, slot * 0.62);
  const maxSpend = Math.max(1, ...points.map((p) => p.spend));
  const maxRes = Math.max(1, ...points.map((p) => p.results));
  const y = (value: number, max: number) => H - 18 - (value / max) * (H - 28);
  const line = points.map((p, i) => `${(i * slot + slot / 2).toFixed(1)},${y(p.results, maxRes).toFixed(1)}`).join(" ");
  const last = points[points.length - 1];
  const total = points.reduce((sum, p) => sum + p.spend, 0);
  const results = points.reduce((sum, p) => sum + p.results, 0);
  return (
    <div>
      <svg
        width="100%"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${t.spendVsResults}: ${money(total)} · ${number(results)} ${t.resultsLower}`}
      >
        {points.map((p, i) => {
          const h = (p.spend / maxSpend) * (H - 28);
          return (
            <rect
              key={p.date}
              className="c2-bar"
              style={delay(Math.min(i * 12, 500))}
              x={(i * slot + (slot - bw) / 2).toFixed(1)}
              y={(H - 18 - h).toFixed(1)}
              width={bw.toFixed(1)}
              height={Math.max(0, h).toFixed(1)}
              rx={Math.min(3, bw / 2)}
              fill="#141414"
            />
          );
        })}
        {points.length > 1 ? (
          <polyline points={line} fill="none" stroke="#FFC645" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        ) : null}
        {last ? (
          <circle cx={((n - 1) * slot + slot / 2).toFixed(1)} cy={y(last.results, maxRes).toFixed(1)} r={4} fill="#FFC645" stroke="#fff" strokeWidth={2} />
        ) : null}
        <text x={0} y={H - 3} fontSize={10} fill="#6b6b6b">
          {t.chartStart}
        </text>
        <text x={W} y={H - 3} fontSize={10} fill="#6b6b6b" textAnchor="end">
          {t.chartEnd}
        </text>
      </svg>
      <div className="mt-2 flex gap-4 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden className="inline-block h-2.5 w-2.5 rounded-[3px] bg-ink" />
          {t.spend} $
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden className="inline-block h-2.5 w-2.5 rounded-[3px] bg-chile" />
          {t.results}
        </span>
      </div>
    </div>
  );
}

export function PlatformCompare({ parts, lang }: { parts: PlatformPart[]; lang: Lang }) {
  const t = dict(lang).marketing;
  const max = Math.max(1, ...parts.map((p) => p.totals.spend));
  return (
    <div className="flex flex-col gap-4 rounded-[22px] bg-card px-4 py-4">
      {parts.map((part, index) => (
        <div key={part.platform} className="c2-rise" style={delay(index * 60)}>
          <div className="flex items-center gap-2 text-[15px]">
            <PlatformDot platform={part.platform} />
            <b className="font-semibold">{AD_PLATFORM_NAMES[part.platform]}</b>
            {part.isExample ? <ExampleBadge lang={lang} /> : null}
            <span className="tabular ml-auto font-semibold">{unitCost(costPerResult(part.totals))}</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-paper">
            <div
              className="h-full origin-left rounded-full"
              style={{
                width: `${((part.totals.spend / max) * 100).toFixed(1)}%`,
                background: part.platform === "google" ? "#9a9a9a" : "#111111",
                opacity: part.platform === "tiktok" ? 0.45 : 1,
              }}
            />
          </div>
          <div className="tabular mt-1.5 flex justify-between text-xs text-muted">
            <span>
              {money(part.totals.spend)} · {number(part.totals.results)} {t.resultsLower}
            </span>
            <span>CTR {rate(ctr(part.totals))}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

export function CampaignRow({
  campaign,
  totals,
  lang,
  index,
  href,
}: {
  campaign: AdCampaignData;
  totals: AdTotals;
  lang: Lang;
  index: number;
  href: string;
}) {
  return (
    <li className="c2-rise border-b border-[#f0f0f0] last:border-b-0" style={delay(120 + index * 50)}>
      <Link href={href} className="c2-tap flex min-h-[64px] items-center gap-3 py-3">
        <PlatformDot platform={campaign.platform} />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-medium leading-snug">{campaign.name}</span>
          <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[13px] text-muted">
            {AD_PLATFORM_NAMES[campaign.platform]}
            <LocationTag lang={lang} locationId={campaign.locationId} />
            <StatusBadge lang={lang} status={campaign.status} />
            {campaign.isExample ? <ExampleBadge lang={lang} /> : null}
          </span>
        </span>
        <span className="tabular shrink-0 text-right">
          <span className="block text-[15px] font-semibold">{money(totals.spend)}</span>
          <span className="block text-xs text-muted">
            {number(totals.results)} · {unitCost(costPerResult(totals))}
          </span>
        </span>
        <ChevronRight size={16} className="shrink-0 text-muted" aria-hidden />
      </Link>
    </li>
  );
}

export function ReadOnlyNote({ lang }: { lang: Lang }) {
  return (
    <p className="flex items-start gap-2.5 px-1 pt-1 text-[13px] leading-5 text-muted">
      <Lock size={16} className="mt-0.5 shrink-0" aria-hidden />
      <span>{dict(lang).marketing.readOnly}</span>
    </p>
  );
}

export function Chips({ children, label }: { children: ReactNode; label: string }) {
  return (
    <nav aria-label={label} className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] md:-mx-8 md:px-8">
      {children}
    </nav>
  );
}

export function Chip({ href, on, children }: { href: string; on: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={on ? "page" : undefined}
      className={`c2-tap inline-flex min-h-10 shrink-0 items-center rounded-full px-4 text-sm ${
        on ? "bg-ink font-semibold text-chile" : "bg-card font-medium text-ink"
      }`}
    >
      {children}
    </Link>
  );
}
