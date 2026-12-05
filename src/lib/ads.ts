import type { LocationId, LocationScope } from "@/lib/location";
import type { BookLine } from "@/lib/accounting";
import { shiftIsoDate } from "@/lib/dates";

/**
 * Marketing (ads). Pure functions only, so the rules are tested without a database.
 *
 * Rules:
 * - Glendale and Avondale never add up, except in "Todos" (Combinado).
 * - A campaign with no location tag is "Sin local": it counts only in Todos
 *   and never posts to a location's books.
 * - Example data (Google, TikTok until connected) never posts to the books.
 * - Owner is read-only toward the ad platforms.
 */

export const AD_PLATFORMS = ["meta", "google", "tiktok"] as const;
export type AdPlatform = (typeof AD_PLATFORMS)[number];

export const AD_RESULT_TYPES = ["messages", "calls", "directions", "purchases"] as const;
export type AdResultType = (typeof AD_RESULT_TYPES)[number];

export const AD_PLATFORM_NAMES: Record<AdPlatform, string> = {
  meta: "Meta",
  google: "Google Ads",
  tiktok: "TikTok Ads",
};

export function isAdPlatform(value: string): value is AdPlatform {
  return (AD_PLATFORMS as readonly string[]).includes(value);
}

export type AdDay = {
  date: string;
  spend: number;
  impressions: number;
  reach: number;
  clicks: number;
  messages: number;
  calls: number;
  directions: number;
  purchases: number;
};

export type AdCampaignData = {
  id: string;
  platform: AdPlatform;
  name: string;
  status: "active" | "paused";
  objective: AdResultType;
  locationId: LocationId | null;
  isExample: boolean;
  days: AdDay[];
};

export type AdTotals = {
  spend: number;
  impressions: number;
  /** Sum of each campaign's reach. One person who saw two campaigns counts twice. */
  reach: number;
  clicks: number;
  results: number;
  messages: number;
  calls: number;
  directions: number;
  purchases: number;
};

export type DateRange = { start: string; end: string };

const round2 = (value: number) => Math.round(value * 100) / 100;

export function dayResults(day: Pick<AdDay, AdResultType>): number {
  return day.messages + day.calls + day.directions + day.purchases;
}

export function emptyTotals(): AdTotals {
  return { spend: 0, impressions: 0, reach: 0, clicks: 0, results: 0, messages: 0, calls: 0, directions: 0, purchases: 0 };
}

function inRange(date: string, range: DateRange): boolean {
  return date >= range.start && date <= range.end;
}

export function campaignTotals(campaign: AdCampaignData, range: DateRange): AdTotals {
  const out = emptyTotals();
  for (const day of campaign.days) {
    if (!inRange(day.date, range)) continue;
    out.spend += day.spend;
    out.impressions += day.impressions;
    out.reach += day.reach;
    out.clicks += day.clicks;
    out.messages += day.messages;
    out.calls += day.calls;
    out.directions += day.directions;
    out.purchases += day.purchases;
  }
  out.results = out.messages + out.calls + out.directions + out.purchases;
  out.spend = round2(out.spend);
  return out;
}

export function addTotals(list: AdTotals[]): AdTotals {
  const out = emptyTotals();
  for (const t of list) {
    out.spend += t.spend;
    out.impressions += t.impressions;
    out.reach += t.reach;
    out.clicks += t.clicks;
    out.results += t.results;
    out.messages += t.messages;
    out.calls += t.calls;
    out.directions += t.directions;
    out.purchases += t.purchases;
  }
  out.spend = round2(out.spend);
  return out;
}

export function totalsFor(campaigns: AdCampaignData[], range: DateRange): AdTotals {
  return addTotals(campaigns.map((campaign) => campaignTotals(campaign, range)));
}

/** CTR = clicks ÷ impressions. Null when there is nothing to divide by. */
export function ctr(t: Pick<AdTotals, "clicks" | "impressions">): number | null {
  return t.impressions > 0 ? t.clicks / t.impressions : null;
}

/** Cost per click = spend ÷ clicks. */
export function cpc(t: Pick<AdTotals, "spend" | "clicks">): number | null {
  return t.clicks > 0 ? t.spend / t.clicks : null;
}

/** Cost per result = spend ÷ results. */
export function costPerResult(t: Pick<AdTotals, "spend" | "results">): number | null {
  return t.results > 0 ? t.spend / t.results : null;
}

/** Change against the previous period. Null when the previous value is zero or missing. */
export function changeRatio(current: number | null, previous: number | null): number | null {
  if (current == null || previous == null || previous === 0) return null;
  return (current - previous) / previous;
}

/**
 * Campaigns for the selected scope. One location shows only its own tagged
 * campaigns. "all" (Todos) shows every campaign, Sin local included.
 */
export function campaignsForScope(campaigns: AdCampaignData[], scope: LocationScope): AdCampaignData[] {
  if (scope === "all") return campaigns;
  return campaigns.filter((campaign) => campaign.locationId === scope);
}

export type LocationPart = { locationId: LocationId | null; totals: AdTotals };

/** Glendale, Avondale and Sin local, each on its own. Used only in Todos. */
export function locationBreakdown(campaigns: AdCampaignData[], range: DateRange): LocationPart[] {
  return ([["glendale"], ["avondale"], [null]] as [LocationId | null][]).map(([locationId]) => ({
    locationId,
    totals: totalsFor(
      campaigns.filter((campaign) => campaign.locationId === locationId),
      range,
    ),
  }));
}

export type PlatformPart = { platform: AdPlatform; isExample: boolean; campaigns: number; totals: AdTotals };

export function platformBreakdown(campaigns: AdCampaignData[], range: DateRange): PlatformPart[] {
  return AD_PLATFORMS.flatMap((platform) => {
    const list = campaigns.filter((campaign) => campaign.platform === platform);
    if (list.length === 0) return [];
    return [
      {
        platform,
        isExample: list.every((campaign) => campaign.isExample),
        campaigns: list.length,
        totals: totalsFor(list, range),
      },
    ];
  });
}

export function datesIn(range: DateRange): string[] {
  const out: string[] = [];
  let date = range.start;
  while (date <= range.end && out.length < 400) {
    out.push(date);
    date = shiftIsoDate(date, 1);
  }
  return out;
}

export type DailyPoint = { date: string; spend: number; results: number };

export function dailySeries(campaigns: AdCampaignData[], range: DateRange): DailyPoint[] {
  const map = new Map(datesIn(range).map((date) => [date, { date, spend: 0, results: 0 }]));
  for (const campaign of campaigns) {
    for (const day of campaign.days) {
      const point = map.get(day.date);
      if (!point) continue;
      point.spend += day.spend;
      point.results += dayResults(day);
    }
  }
  return [...map.values()].map((point) => ({ ...point, spend: round2(point.spend) }));
}

/* ---------------- Periods ---------------- */

export type AdPeriodKind = "7" | "30" | "month" | "custom";
export type AdPeriod = DateRange & { kind: AdPeriodKind };

const ISO = /^\d{4}-\d{2}-\d{2}$/;

function monthStart(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

function monthEnd(iso: string): string {
  const [year, month] = iso.split("-").map(Number);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${iso.slice(0, 7)}-${String(last).padStart(2, "0")}`;
}

/**
 * Periods end yesterday (Phoenix), because the platforms report a day after it closes.
 * "month" is the month that contains yesterday, from the 1st to yesterday.
 * "custom" needs both dates, at most 366 days, and no later than yesterday.
 */
export function parseAdPeriod(
  kind: string | undefined,
  from: string | undefined,
  to: string | undefined,
  today: string,
): AdPeriod {
  const yesterday = shiftIsoDate(today, -1);
  if (kind === "7") return { kind: "7", start: shiftIsoDate(yesterday, -6), end: yesterday };
  if (kind === "month") return { kind: "month", start: monthStart(yesterday), end: yesterday };
  if (kind === "custom" && from && to && ISO.test(from) && ISO.test(to)) {
    const end = to > yesterday ? yesterday : to;
    if (from <= end && datesIn({ start: from, end }).length <= 366) return { kind: "custom", start: from, end };
  }
  return { kind: "30", start: shiftIsoDate(yesterday, -29), end: yesterday };
}

/** The same number of days right before. A month compares with the whole previous month. */
export function previousPeriod(period: AdPeriod): DateRange {
  if (period.kind === "month") {
    const end = shiftIsoDate(period.start, -1);
    return { start: monthStart(end), end: monthEnd(end) };
  }
  const days = datesIn(period).length;
  const end = shiftIsoDate(period.start, -1);
  return { start: shiftIsoDate(end, -(days - 1)), end };
}

/* ---------------- Contabilidad ---------------- */

export const MARKETING_ACCOUNT = "6500";

export type ManualMarketingEntry = {
  locationId: string;
  date: string;
  vendor: string | null;
  memo: string | null;
};

const PLATFORM_WORDS: Record<AdPlatform, RegExp> = {
  meta: /\b(meta|facebook|instagram|fb|ig)\b/i,
  google: /\bgoogle\b/i,
  tiktok: /\btik\s?tok\b/i,
};

/** Which platform a hand-entered Marketing expense names, if any. */
export function platformInText(text: string | null | undefined): AdPlatform | null {
  if (!text) return null;
  for (const platform of AD_PLATFORMS) if (PLATFORM_WORDS[platform].test(text)) return platform;
  return null;
}

export type SkippedAdMonth = { platform: AdPlatform; locationId: LocationId; month: string; amount: number };

/**
 * Ad spend → the Marketing account (6500) of the location that bought it, one line
 * per platform, location and day. Read-only: the line comes from Marketing.
 *
 * No double count: when someone already entered a Marketing expense by hand that
 * names the platform (Meta, Facebook, Instagram, Google, TikTok) for that location
 * and month, that month's ad spend for the platform posts $0 and is listed as skipped.
 * A line that was posted before and is now skipped reverses with an adjustment.
 */
export function adBookLines(
  campaigns: AdCampaignData[],
  manual: ManualMarketingEntry[],
): { lines: BookLine[]; skipped: SkippedAdMonth[] } {
  const covered = new Set<string>();
  for (const entry of manual) {
    const platform = platformInText(entry.vendor) ?? platformInText(entry.memo);
    if (!platform) continue;
    covered.add(`${platform}:${entry.locationId}:${entry.date.slice(0, 7)}`);
  }

  const byDay = new Map<string, { platform: AdPlatform; locationId: LocationId; date: string; spend: number }>();
  for (const campaign of campaigns) {
    if (campaign.isExample || campaign.locationId == null) continue;
    for (const day of campaign.days) {
      const key = `${campaign.platform}:${campaign.locationId}:${day.date}`;
      const row = byDay.get(key) ?? { platform: campaign.platform, locationId: campaign.locationId, date: day.date, spend: 0 };
      row.spend += day.spend;
      byDay.set(key, row);
    }
  }

  const lines: BookLine[] = [];
  const skipped = new Map<string, SkippedAdMonth>();
  for (const [key, row] of [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const month = row.date.slice(0, 7);
    const monthKey = `${row.platform}:${row.locationId}:${month}`;
    const isCovered = covered.has(monthKey);
    const spend = round2(row.spend);
    if (isCovered && spend !== 0) {
      const item = skipped.get(monthKey) ?? { platform: row.platform, locationId: row.locationId, month, amount: 0 };
      item.amount = round2(item.amount + spend);
      skipped.set(monthKey, item);
    }
    lines.push({
      locationId: row.locationId,
      date: row.date,
      accountCode: MARKETING_ACCOUNT,
      amount: isCovered ? 0 : spend,
      source: "ads",
      sourceKey: `ads:${key}`,
      memo: `${AD_PLATFORM_NAMES[row.platform]} · Marketing`,
      vendor: null,
    });
  }
  return { lines, skipped: [...skipped.values()] };
}
