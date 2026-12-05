import { Prisma } from "@prisma/client";
import { explainPrediction, productLabel, type NamedAnomaly, type NamedPrediction } from "@/lib/inventory-suggestion-copy";
import { dict } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { phoenixToday, shiftIsoDate } from "@/lib/dates";
import { isStockStatus, quotedLowDays, quotedOutDays, suggestionsForLocations, barcodeOwnersFromCounts, type HistoryEvent } from "@/lib/inventory-suggestions";
import { locationIdsForScope, type LocationId, type LocationScope } from "@/lib/location";
import { normalizeSquareName, squareOrdersConfigured, usageByInventoryItem } from "@/lib/square-orders";

const HISTORY_DAYS = 365;
const SALES_DAYS = 28;

export type SuggestionReport = {
  historySource: "team-events" | "snapshots" | "none";
  squareConnected: boolean;
  locations: Array<{
    locationId: LocationId;
    predictions: NamedPrediction[];
    anomalies: NamedAnomaly[];
    insufficient: number;
  }>;
  catalog: Array<{ itemId: string; name: string; nameEn: string }>;
  maps: Array<{ id: string; squareName: string; itemId: string; unitsPerSale: number; itemName: string }>;
  unmapped: Array<{ locationId: LocationId; name: string; quantity: number }>;
};

export async function loadInventorySuggestions(scope: LocationScope, now = new Date()): Promise<SuggestionReport> {
  const ids = locationIdsForScope(scope);
  const today = phoenixToday(now);
  const historySince = new Date(now.getTime() - HISTORY_DAYS * 86_400_000);
  const salesSince = shiftIsoDate(today, -(SALES_DAYS - 1));

  const [items, events, barcodes, cursors, maps, lines] = await Promise.all([
    prisma.teamInventoryItem.findMany({
      where: { locationId: { in: ids } },
      orderBy: [{ name: "asc" }],
    }),
    prisma.inventoryStatusEvent.findMany({
      where: { locationId: { in: ids }, at: { gte: historySince } },
      orderBy: { at: "asc" },
    }),
    prisma.inventoryKnownBarcode.findMany(),
    prisma.inventoryEventCursor.findMany({ where: { locationId: { in: ids } } }),
    prisma.inventorySalesMap.findMany({ orderBy: [{ squareName: "asc" }, { itemId: "asc" }] }),
    prisma.squareOrderLine.findMany({
      where: { locationId: { in: ids }, phoenixDate: { gte: salesSince } },
    }),
  ]);

  const owners = barcodeOwnersFromCounts(
    barcodes.map((row) => ({ barcode: row.barcode, itemId: row.itemId, count: row.seenCount })),
  );
  const mapRows = maps.map((row) => ({
    squareName: row.squareName,
    itemId: row.itemId,
    unitsPerSale: row.unitsPerSale.toNumber(),
  }));
  const usage = usageByInventoryItem({
    maps: mapRows,
    lines: lines.map((line) => ({
      locationId: line.locationId as LocationId,
      phoenixDate: line.phoenixDate,
      itemName: line.itemName,
      quantity: line.quantity.toNumber(),
    })),
  });

  const names = new Map<string, { name: string; nameEn: string }>();
  for (const item of items) {
    if (!names.has(item.itemId)) names.set(item.itemId, { name: item.name, nameEn: item.nameEn });
  }

  const blocks = suggestionsForLocations(
    ids.map((locationId) => {
      const locationItems = items.filter((item) => item.locationId === locationId);
      const locationEvents = events
        .filter((event) => event.locationId === locationId)
        .map((event) => toHistoryEvent(event));
      const reviewTimes = [
        ...locationItems.map((item) => latestTouch(item.lastCountedAt, item.lastUpdatedAt)),
        ...locationEvents.filter((event) => event.source === "team-event").map((event) => event.at),
      ].filter((value): value is number => value != null);
      const historyTimes = locationEvents.map((event) => event.at);
      return {
        locationId,
        now: now.getTime(),
        today,
        observedSince: minOrNull(historyTimes),
        latestReviewAt: maxOrNull(reviewTimes),
        barcodeOwners: owners,
        events: locationEvents,
        items: locationItems.map((item) => {
          const status = isStockStatus(item.status) ? item.status : "unreviewed";
          const selected = locationEvents.filter((event) => event.itemId === item.itemId);
          const matching = [...selected].reverse().find((event) => event.statusAfter === status);
          return {
            itemId: item.itemId,
            status,
            statusSince: matching?.at ?? parseTime(item.lastUpdatedAt),
            touchedAt: latestTouch(item.lastCountedAt, item.lastUpdatedAt),
            sales: usage
              .filter((row) => row.locationId === locationId && row.itemId === item.itemId)
              .map((row) => ({ date: row.date, quantity: row.quantity })),
          };
        }),
      };
    }),
  );

  const locations = blocks.map((block) => ({
    locationId: block.locationId,
    predictions: block.predictions.map((prediction) => ({
      ...prediction,
      name: names.get(prediction.itemId)?.name ?? prediction.itemId,
      nameEn: names.get(prediction.itemId)?.nameEn ?? prediction.itemId,
    })),
    anomalies: block.anomalies.map((anomaly) => ({
      ...anomaly,
      name: anomaly.itemId ? (names.get(anomaly.itemId)?.name ?? anomaly.itemId) : null,
      nameEn: anomaly.itemId ? (names.get(anomaly.itemId)?.nameEn ?? anomaly.itemId) : null,
      otherName: anomaly.otherItemId ? (names.get(anomaly.otherItemId)?.name ?? anomaly.otherItemId) : null,
      otherNameEn: anomaly.otherItemId ? (names.get(anomaly.otherItemId)?.nameEn ?? anomaly.otherItemId) : null,
    })),
    insufficient: block.predictions.filter((prediction) => prediction.insufficient && !prediction.alreadyOut && prediction.daysUntilLow == null && prediction.daysUntilOut == null).length,
  }));

  const report: SuggestionReport = {
    historySource: historySource(cursors.map((row) => row.source), events.length),
    squareConnected: squareOrdersConfigured(),
    locations,
    catalog: [...names.entries()]
      .map(([itemId, value]) => ({ itemId, name: value.name, nameEn: value.nameEn }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    maps: maps.map((row) => ({
      id: row.id,
      squareName: row.squareName,
      itemId: row.itemId,
      unitsPerSale: row.unitsPerSale.toNumber(),
      itemName: names.get(row.itemId)?.name ?? row.itemId,
    })),
    unmapped: unmappedLines(lines, new Set(mapRows.map((row) => normalizeSquareName(row.squareName)))),
  };

  await publishRunoutAlerts(report, today);
  return report;
}

async function publishRunoutAlerts(report: SuggestionReport, today: string): Promise<void> {
  try {
    for (const location of report.locations) {
      for (const prediction of location.predictions) {
        const outDays = quotedOutDays(prediction);
        const lowDays = quotedLowDays(prediction);
        const days = outDays ?? lowDays;
        if (days == null) continue;
        try {
          await prisma.inventoryRunoutNotice.create({
            data: { locationId: location.locationId, itemId: prediction.itemId, date: today },
          });
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") continue;
          throw error;
        }
        const es = alertText("es", prediction, outDays != null);
        const en = alertText("en", prediction, outDays != null);
        await prisma.alert.create({
          data: {
            locationId: location.locationId,
            type: "inventory_runout",
            severity: days <= 1 ? "critical" : "warning",
            title: en.title,
            body: JSON.stringify({ es, en }),
            date: today,
            href: "/inventory",
          },
        });
      }
    }
  } catch (error) {
    console.error("Run-out alert was not saved", error instanceof Error ? error.message : "unknown");
  }
}

function alertText(lang: "es" | "en", prediction: NamedPrediction, useOut: boolean): { title: string; body: string } {
  const t = dict(lang).inventory.suggestions;
  const name = productLabel(lang, prediction);
  const days = (useOut ? prediction.daysUntilOut : prediction.daysUntilLow) ?? 0;
  return {
    title: useOut ? t.runout(name, days) : t.runningLow(name, days),
    body: explainPrediction(lang, prediction).join(" "),
  };
}

function toHistoryEvent(row: {
  itemId: string;
  source: string;
  at: Date;
  statusBefore: string | null;
  statusAfter: string | null;
  purchase: string | null;
  delivery: string | null;
  action: string | null;
  barcode: string | null;
  actorLabel: string | null;
}): HistoryEvent {
  return {
    itemId: row.itemId,
    source: row.source === "team-event" ? "team-event" : "sync-snapshot",
    at: row.at.getTime(),
    statusBefore: isStockStatus(row.statusBefore) ? row.statusBefore : null,
    statusAfter: isStockStatus(row.statusAfter) ? row.statusAfter : null,
    purchase: row.purchase,
    delivery: row.delivery,
    action: row.action,
    barcode: row.barcode,
    actorLabel: row.actorLabel,
  };
}

function historySource(sources: Array<string | null>, eventCount: number): SuggestionReport["historySource"] {
  if (sources.some((source) => source === "team-events")) return "team-events";
  if (eventCount > 0 || sources.some((source) => source === "missing")) return "snapshots";
  return "none";
}

function unmappedLines(
  lines: Array<{ locationId: string; itemName: string; quantity: { toNumber(): number }; phoenixDate: string }>,
  mapped: Set<string>,
): SuggestionReport["unmapped"] {
  const totals = new Map<string, { locationId: LocationId; name: string; quantity: number }>();
  for (const line of lines) {
    const name = line.itemName.trim();
    if (!name || mapped.has(normalizeSquareName(name))) continue;
    if (line.locationId !== "glendale" && line.locationId !== "avondale") continue;
    const key = `${line.locationId}|${normalizeSquareName(name)}`;
    const quantity = line.quantity.toNumber();
    const existing = totals.get(key);
    if (existing) existing.quantity += quantity;
    else totals.set(key, { locationId: line.locationId, name, quantity });
  }
  return [...totals.values()]
    .filter((row) => row.quantity > 0)
    .sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name))
    .slice(0, 12);
}

function parseTime(value: string | null): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function latestTouch(counted: string | null, updated: string | null): number | null {
  return maxOrNull([parseTime(counted), parseTime(updated)]);
}

function maxOrNull(values: Array<number | null>): number | null {
  const nums = values.filter((value): value is number => value != null);
  if (nums.length === 0) return null;
  return Math.max(...nums);
}

function minOrNull(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.min(...values);
}
