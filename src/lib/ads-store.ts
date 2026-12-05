import { prisma } from "@/lib/db";
import { isLocationId, locationIdsForScope, type LocationScope } from "@/lib/location";
import {
  AD_RESULT_TYPES,
  MARKETING_ACCOUNT,
  adBookLines,
  isAdPlatform,
  type AdCampaignData,
  type AdPlatform,
  type AdResultType,
  type DateRange,
  type SkippedAdMonth,
} from "@/lib/ads";
import type { BookLine } from "@/lib/accounting";

/** Read-only. Nothing here writes to Meta, Google or TikTok. */

function num(value: { toNumber(): number } | number | null | undefined): number {
  if (value == null) return 0;
  return typeof value === "number" ? value : value.toNumber();
}

function objective(value: string): AdResultType {
  return (AD_RESULT_TYPES as readonly string[]).includes(value) ? (value as AdResultType) : "messages";
}

type Row = Awaited<ReturnType<typeof queryCampaigns>>[number];

function queryCampaigns(range: DateRange, id?: string) {
  return prisma.adCampaign.findMany({
    where: id ? { id } : undefined,
    include: { stats: { where: { date: { gte: range.start, lte: range.end } }, orderBy: { date: "asc" } } },
    orderBy: { name: "asc" },
  });
}

function toData(row: Row): AdCampaignData | null {
  if (!isAdPlatform(row.platform)) return null;
  return {
    id: row.id,
    platform: row.platform,
    name: row.name,
    status: row.status === "paused" ? "paused" : "active",
    objective: objective(row.objective),
    locationId: row.locationId && isLocationId(row.locationId) ? row.locationId : null,
    isExample: row.isExample,
    days: row.stats.map((stat) => ({
      date: stat.date,
      spend: num(stat.spend),
      impressions: stat.impressions,
      reach: stat.reach,
      clicks: stat.clicks,
      messages: stat.messages,
      calls: stat.calls,
      directions: stat.directions,
      purchases: stat.purchases,
    })),
  };
}

/** Every campaign with its days inside `range` (pass current + previous period together). */
export async function loadAdCampaigns(range: DateRange): Promise<AdCampaignData[]> {
  const rows = await queryCampaigns(range);
  return rows.flatMap((row) => {
    const data = toData(row);
    return data ? [data] : [];
  });
}

export async function loadAdCampaign(id: string, range: DateRange): Promise<AdCampaignData | null> {
  const rows = await queryCampaigns(range, id);
  return rows[0] ? toData(rows[0]) : null;
}

/** Which platforms have any campaign rows, and whether they are example data. */
export async function adPlatformsPresent(): Promise<Record<AdPlatform, "none" | "example" | "data">> {
  const rows = await prisma.adCampaign.groupBy({ by: ["platform", "isExample"], _count: { _all: true } });
  const out: Record<AdPlatform, "none" | "example" | "data"> = { meta: "none", google: "none", tiktok: "none" };
  for (const row of rows) {
    if (!isAdPlatform(row.platform)) continue;
    if (!row.isExample) out[row.platform] = "data";
    else if (out[row.platform] === "none") out[row.platform] = "example";
  }
  return out;
}

/** Ad spend lines for syncLedger, after skipping months already entered by hand. */
export async function adBookFacts(): Promise<{ lines: BookLine[]; skipped: SkippedAdMonth[] }> {
  const [rows, manual] = await Promise.all([
    prisma.adCampaign.findMany({ where: { isExample: false, locationId: { not: null } }, include: { stats: true } }),
    prisma.ledgerEntry.findMany({
      where: { source: "manual", account: { code: MARKETING_ACCOUNT } },
      select: { locationId: true, date: true, vendor: true, memo: true },
    }),
  ]);
  const campaigns = rows.flatMap((row) => {
    const data = toData(row);
    return data ? [data] : [];
  });
  return adBookLines(campaigns, manual);
}

export type AdBooksNote = {
  /** Ad spend already in the Marketing account for this scope and period. */
  posted: { platform: AdPlatform; amount: number }[];
  /** Months not posted because a hand-entered expense already covers them. */
  skipped: SkippedAdMonth[];
  /** Spend on campaigns with no location tag. Never in a location's P&L. */
  untagged: number;
};

/** What the Contabilidad screen says about ads under Marketing. */
export async function adBooksNote(scope: LocationScope, range: DateRange): Promise<AdBooksNote> {
  const ids = locationIdsForScope(scope);
  const [entries, facts, untaggedStats] = await Promise.all([
    prisma.ledgerEntry.findMany({
      where: { sourceKey: { startsWith: "ads:" }, locationId: { in: ids }, date: { gte: range.start, lte: range.end } },
      select: { sourceKey: true, amount: true },
    }),
    adBookFacts(),
    scope === "all"
      ? prisma.adDailyStat.aggregate({
          where: { date: { gte: range.start, lte: range.end }, campaign: { locationId: null, isExample: false } },
          _sum: { spend: true },
        })
      : Promise.resolve(null),
  ]);
  const byPlatform = new Map<AdPlatform, number>();
  for (const entry of entries) {
    const platform = entry.sourceKey.split(":")[1] ?? "";
    if (!isAdPlatform(platform)) continue;
    byPlatform.set(platform, (byPlatform.get(platform) ?? 0) + num(entry.amount));
  }
  const months = new Set<string>();
  for (let month = range.start.slice(0, 7); month <= range.end.slice(0, 7); ) {
    months.add(month);
    const [y, m] = month.split("-").map(Number);
    month = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  }
  return {
    posted: [...byPlatform.entries()]
      .map(([platform, amount]) => ({ platform, amount: Math.round(amount * 100) / 100 }))
      .filter((row) => row.amount !== 0),
    skipped: facts.skipped.filter((row) => (ids as string[]).includes(row.locationId) && months.has(row.month)),
    untagged: num(untaggedStats?._sum.spend ?? 0),
  };
}

/** The Marketing campaigns entered by hand before ads were tracked. Kept as they are. */
export async function loadLegacyCampaigns(scope: LocationScope) {
  const ids = locationIdsForScope(scope);
  const rows = await prisma.marketingCampaign.findMany({ orderBy: { startDate: "desc" } });
  return rows.filter((row) => (scope === "all" ? true : row.locationId != null && (ids as string[]).includes(row.locationId)));
}
