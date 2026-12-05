import type { LocationId } from "@/lib/location";
import { shiftIsoDate } from "@/lib/dates";

/**
 * Deterministic run-out estimates from status history.
 * Team inventory is a status (sufficient / low / out / unreviewed), not a count.
 * Days are medians of completed transitions, optionally shortened or lengthened
 * by recent item sales. Fewer than two completed cycles returns no number.
 * Glendale and Avondale are never averaged together.
 */

export const MS_PER_DAY = 86_400_000;
export const MIN_CYCLES = 2;
export const REVIEW_STALE_MS = 2 * MS_PER_DAY;
export const FLIP_WINDOW_MS = 2 * MS_PER_DAY;
export const RECEIPT_WINDOW_MS = MS_PER_DAY;
export const SALES_MIN_DAYS = 7;
export const RUNOUT_OUT_WITHIN_DAYS = 7;
export const RUNOUT_LOW_WITHIN_DAYS = 3;

const TRACKED = new Set(["sufficient", "low", "out"]);

export type StockStatus = "unreviewed" | "sufficient" | "low" | "out";
export type HistorySource = "team-event" | "sync-snapshot";
export type Confidence = "none" | "low" | "medium" | "high";
export type SalesTrend = "up" | "down" | "flat" | "none";

export type HistoryEvent = {
  itemId: string;
  source: HistorySource;
  at: number;
  statusBefore: StockStatus | null;
  statusAfter: StockStatus | null;
  purchase: string | null;
  delivery: string | null;
  action: string | null;
  barcode: string | null;
  actorLabel: string | null;
};

export type DailyUsage = { date: string; quantity: number };

export type StatusChange = {
  at: number;
  from: StockStatus | null;
  to: StockStatus;
  actor: string | null;
};

export type ItemPrediction = {
  locationId: LocationId;
  itemId: string;
  status: StockStatus;
  daysUntilLow: number | null;
  daysUntilOut: number | null;
  confidence: Confidence;
  insufficient: boolean;
  alreadyLow: boolean;
  alreadyOut: boolean;
  cycles: {
    sufficientToLow: number;
    lowToOut: number;
    sufficientToOut: number;
    restocks: number;
    restockGaps: number;
    avgSufficientDays: number | null;
    avgLowDays: number | null;
    avgRestockDays: number | null;
    daysInStatus: number | null;
  };
  sales: {
    applied: boolean;
    observedDays: number;
    recentDaily: number | null;
    baselineDaily: number | null;
    trend: SalesTrend;
  };
  lastChanges: StatusChange[];
};

export type AnomalyKind =
  | "skip_low"
  | "flip_flop"
  | "out_after_receipt"
  | "location_stale"
  | "stale_unreviewed"
  | "barcode_mismatch";

export type Anomaly = {
  kind: AnomalyKind;
  locationId: LocationId;
  itemId: string | null;
  at: number | null;
  barcode: string | null;
  otherItemId: string | null;
};

export type SalesRead = {
  applied: boolean;
  observedDays: number;
  recentDaily: number | null;
  baselineDaily: number | null;
  trend: SalesTrend;
  byDow: number[];
  scale: number | null;
  clamped: boolean;
};

type LocationInput = {
  locationId: LocationId;
  now: number;
  today: string;
  observedSince: number | null;
  latestReviewAt: number | null;
  items: Array<{
    itemId: string;
    status: StockStatus;
    statusSince: number | null;
    touchedAt: number | null;
    sales: DailyUsage[] | null;
  }>;
  events: HistoryEvent[];
  barcodeOwners: Map<string, string>;
};

export function isStockStatus(value: string | null | undefined): value is StockStatus {
  return value === "unreviewed" || value === "sufficient" || value === "low" || value === "out";
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

export function weekdayIndex(iso: string): number {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

/** Calendar days to consume `units`, walking forward from startDate. Weekday rates keep their shape. */
export function walkDays(units: number, startDate: string, byDow: number[], scale: number): number {
  if (units <= 0) return 0;
  let left = units;
  let days = 0;
  let cursor = startDate;
  while (left > 0 && days < 90) {
    const use = (byDow[weekdayIndex(cursor)] ?? 0) * scale;
    days += 1;
    if (use > 0) left -= use;
    cursor = shiftIsoDate(cursor, 1);
  }
  return days;
}

/**
 * Team events win for a product once any exist. Snapshots are the fallback
 * when that product has no Team events (the events endpoint 404'd, or has not
 * mentioned the product yet).
 */
export function selectHistory(events: HistoryEvent[]): HistoryEvent[] {
  const byItem = new Map<string, HistoryEvent[]>();
  for (const event of events) {
    const list = byItem.get(event.itemId);
    if (list) list.push(event);
    else byItem.set(event.itemId, [event]);
  }
  const selected: HistoryEvent[] = [];
  for (const list of byItem.values()) {
    const team = list.filter((event) => event.source === "team-event");
    selected.push(...(team.length > 0 ? team : list.filter((event) => event.source === "sync-snapshot")));
  }
  selected.sort((a, b) => a.at - b.at || a.itemId.localeCompare(b.itemId));
  return selected;
}

export function barcodeOwnersFromCounts(rows: Array<{ barcode: string; itemId: string; count: number }>): Map<string, string> {
  const grouped = new Map<string, Array<{ itemId: string; count: number }>>();
  for (const row of rows) {
    const list = grouped.get(row.barcode);
    if (list) list.push({ itemId: row.itemId, count: row.count });
    else grouped.set(row.barcode, [{ itemId: row.itemId, count: row.count }]);
  }
  const owners = new Map<string, string>();
  for (const [barcode, list] of grouped) {
    const ranked = [...list].sort((a, b) => b.count - a.count || a.itemId.localeCompare(b.itemId));
    const top = ranked[0];
    const second = ranked[1];
    if (top && top.count >= 2 && (!second || top.count > second.count)) owners.set(barcode, top.itemId);
  }
  return owners;
}

export function readSales(rows: DailyUsage[], today: string): SalesRead {
  const empty: SalesRead = {
    applied: false,
    observedDays: 0,
    recentDaily: null,
    baselineDaily: null,
    trend: "none",
    byDow: [0, 0, 0, 0, 0, 0, 0],
    scale: null,
    clamped: false,
  };
  const end = shiftIsoDate(today, -1);
  const start = shiftIsoDate(end, -27);
  const inWindow = new Map<string, number>();
  for (const row of rows) {
    if (row.date < start || row.date > end) continue;
    inWindow.set(row.date, (inWindow.get(row.date) ?? 0) + row.quantity);
  }
  const distinct = [...inWindow.keys()].sort();
  if (distinct.length < SALES_MIN_DAYS) return { ...empty, observedDays: distinct.length };

  const spanStart = distinct[0];
  const spanEnd = distinct[distinct.length - 1];
  const days: Array<{ date: string; qty: number }> = [];
  for (let cursor = spanStart; cursor <= spanEnd; cursor = shiftIsoDate(cursor, 1)) {
    days.push({ date: cursor, qty: inWindow.get(cursor) ?? 0 });
  }
  const baseline = mean(days.map((day) => day.qty));
  const recentDates = datesEnding(end, 7).filter((date) => date >= spanStart && date <= spanEnd);
  const priorDates = datesEnding(shiftIsoDate(end, -7), 7).filter((date) => date >= spanStart && date <= spanEnd);
  const recentDaily = recentDates.length ? mean(recentDates.map((date) => inWindow.get(date) ?? 0)) : null;
  const priorDaily = priorDates.length ? mean(priorDates.map((date) => inWindow.get(date) ?? 0)) : null;
  const byDow = [0, 0, 0, 0, 0, 0, 0];
  const byCount = [0, 0, 0, 0, 0, 0, 0];
  for (const day of days) {
    const dow = weekdayIndex(day.date);
    byDow[dow] += day.qty;
    byCount[dow] += 1;
  }
  for (let index = 0; index < 7; index += 1) {
    byDow[index] = byCount[index] ? byDow[index] / byCount[index] : baseline;
  }
  let trend: SalesTrend = "none";
  if (recentDaily != null && priorDaily != null && priorDates.length >= 7) {
    if (recentDaily > priorDaily * 1.15) trend = "up";
    else if (recentDaily < priorDaily * 0.85) trend = "down";
    else trend = "flat";
  }
  if (baseline <= 0 || recentDaily == null) {
    return { ...empty, observedDays: distinct.length, recentDaily, baselineDaily: baseline, trend, byDow };
  }
  const raw = recentDaily / baseline;
  const clamped = raw < 0.5 || raw > 2;
  const scale = Math.min(2, Math.max(0.5, raw));
  return {
    applied: true,
    observedDays: distinct.length,
    recentDaily,
    baselineDaily: baseline,
    trend,
    byDow,
    scale,
    clamped,
  };
}

export function predictItem(input: {
  locationId: LocationId;
  itemId: string;
  status: StockStatus;
  statusSince: number | null;
  events: HistoryEvent[];
  sales: DailyUsage[] | null;
  now: number;
  today: string;
}): ItemPrediction {
  const selected = selectHistory(input.events.filter((event) => event.itemId === input.itemId));
  const points = statusPoints(selected);
  const cycles = collectCycles(points);
  const sales = readSales(input.sales ?? [], input.today);
  const elapsed = elapsedMs(points, input.status, input.statusSince, input.now);
  const lastChanges = collectChanges(selected).slice(-3);

  const base: ItemPrediction = {
    locationId: input.locationId,
    itemId: input.itemId,
    status: input.status,
    daysUntilLow: null,
    daysUntilOut: null,
    confidence: "none",
    insufficient: true,
    alreadyLow: input.status === "low",
    alreadyOut: input.status === "out",
    cycles: {
      sufficientToLow: cycles.sufToLow.length,
      lowToOut: cycles.lowToOut.length,
      sufficientToOut: cycles.sufToOut.length,
      restocks: cycles.restocks.length,
      restockGaps: cycles.restockGaps.length,
      avgSufficientDays: roundDays(median(cycles.sufToLow)),
      avgLowDays: roundDays(median(cycles.lowToOut)),
      avgRestockDays: roundDays(median(cycles.restockGaps)),
      daysInStatus: points.length > 0 || input.statusSince != null ? roundDaysFromMs(elapsed) : null,
    },
    sales: {
      applied: sales.applied,
      observedDays: sales.observedDays,
      recentDaily: sales.recentDaily,
      baselineDaily: sales.baselineDaily,
      trend: sales.trend,
    },
    lastChanges,
  };

  if (input.status === "unreviewed" || input.status === "out") return base;

  if (input.status === "low") {
    if (cycles.lowToOut.length < MIN_CYCLES) return base;
    const remaining = Math.max(0, (median(cycles.lowToOut) ?? 0) - elapsed);
    base.daysUntilLow = 0;
    base.daysUntilOut = adjustedDays(remaining, sales, input.today);
    base.insufficient = false;
    base.confidence = confidenceFor(cycles.lowToOut.length, sales);
    return base;
  }

  const sufMedian = median(cycles.sufToLow);
  if (cycles.sufToLow.length >= MIN_CYCLES && sufMedian != null) {
    const remaining = Math.max(0, sufMedian - elapsed);
    base.daysUntilLow = adjustedDays(remaining, sales, input.today);
    base.insufficient = false;
  }

  if (cycles.lowToOut.length >= MIN_CYCLES && base.daysUntilLow != null) {
    const lowMs = median(cycles.lowToOut) ?? 0;
    const lowDays = adjustedDays(lowMs, sales, shiftIsoDate(input.today, base.daysUntilLow));
    base.daysUntilOut = base.daysUntilLow + lowDays;
  } else if (base.daysUntilLow == null && cycles.sufToOut.length >= MIN_CYCLES) {
    const remaining = Math.max(0, (median(cycles.sufToOut) ?? 0) - elapsed);
    base.daysUntilOut = adjustedDays(remaining, sales, input.today);
    base.insufficient = false;
  }

  if (!base.insufficient) {
    const samples = sampleCount(base, cycles);
    base.confidence = confidenceFor(samples, sales);
  }
  return base;
}

/** Days the card should quote. Out estimate wins. Low-only does not say "runs out". */
export function quotedOutDays(prediction: ItemPrediction): number | null {
  if (prediction.alreadyOut || prediction.insufficient) return null;
  if (prediction.daysUntilOut == null) return null;
  if (prediction.daysUntilOut > RUNOUT_OUT_WITHIN_DAYS) return null;
  if (prediction.status !== "sufficient" && prediction.status !== "low") return null;
  return prediction.daysUntilOut;
}

export function quotedLowDays(prediction: ItemPrediction): number | null {
  if (prediction.alreadyOut || prediction.alreadyLow || prediction.insufficient) return null;
  if (prediction.daysUntilOut != null) return null;
  if (prediction.daysUntilLow == null) return null;
  if (prediction.daysUntilLow > RUNOUT_LOW_WITHIN_DAYS) return null;
  return prediction.daysUntilLow;
}

export function hasEstimate(prediction: ItemPrediction): boolean {
  if (prediction.alreadyOut) return false;
  return prediction.daysUntilLow != null || prediction.daysUntilOut != null;
}

export function detectAnomalies(input: {
  locationId: LocationId;
  now: number;
  observedSince: number | null;
  latestReviewAt: number | null;
  items: Array<{ itemId: string; status: StockStatus; touchedAt: number | null }>;
  events: HistoryEvent[];
  barcodeOwners: Map<string, string>;
}): Anomaly[] {
  const selected = selectHistory(input.events);
  const anomalies: Anomaly[] = [];
  const byItem = new Map<string, HistoryEvent[]>();
  for (const event of selected) {
    const list = byItem.get(event.itemId);
    if (list) list.push(event);
    else byItem.set(event.itemId, [event]);
  }

  for (const [itemId, events] of byItem) {
    const skip = skipLow(events);
    if (skip) anomalies.push(anomaly("skip_low", input.locationId, itemId, skip));
    const flip = flipFlop(events);
    if (flip) anomalies.push(anomaly("flip_flop", input.locationId, itemId, flip));
    const after = outAfterReceipt(events);
    if (after) anomalies.push(anomaly("out_after_receipt", input.locationId, itemId, after));
    for (const mismatch of barcodeMismatches(events, input.barcodeOwners)) {
      anomalies.push({
        kind: "barcode_mismatch",
        locationId: input.locationId,
        itemId,
        at: mismatch.at,
        barcode: mismatch.barcode,
        otherItemId: mismatch.otherItemId,
      });
    }
  }

  const locationStale = isLocationStale(input.now, input.latestReviewAt, input.observedSince);
  if (locationStale) {
    anomalies.push(anomaly("location_stale", input.locationId, null, input.latestReviewAt ?? input.observedSince));
  } else {
    const othersReviewed = input.items.some(
      (item) => item.status !== "unreviewed" && item.touchedAt != null && input.now - item.touchedAt < REVIEW_STALE_MS,
    );
    if (othersReviewed) {
      for (const item of input.items) {
        if (item.status !== "unreviewed") continue;
        const stale = item.touchedAt == null || input.now - item.touchedAt >= REVIEW_STALE_MS;
        if (!stale) continue;
        anomalies.push(anomaly("stale_unreviewed", input.locationId, item.itemId, item.touchedAt));
      }
    }
  }

  return anomalies;
}

/**
 * One block per location. This function does not add Glendale to Avondale
 * or return a single combined prediction.
 */
export function suggestionsForLocations(locations: LocationInput[]): Array<{
  locationId: LocationId;
  predictions: ItemPrediction[];
  anomalies: Anomaly[];
}> {
  return locations.map((location) => {
    const selected = selectHistory(location.events);
    return {
      locationId: location.locationId,
      predictions: location.items.map((item) =>
        predictItem({
          locationId: location.locationId,
          itemId: item.itemId,
          status: item.status,
          statusSince: item.statusSince,
          events: selected,
          sales: item.sales,
          now: location.now,
          today: location.today,
        }),
      ),
      anomalies: detectAnomalies({
        locationId: location.locationId,
        now: location.now,
        observedSince: location.observedSince,
        latestReviewAt: location.latestReviewAt,
        items: location.items,
        events: selected,
        barcodeOwners: location.barcodeOwners,
      }),
    };
  });
}

function anomaly(
  kind: AnomalyKind,
  locationId: LocationId,
  itemId: string | null,
  at: number | null,
): Anomaly {
  return { kind, locationId, itemId, at, barcode: null, otherItemId: null };
}

function statusPoints(events: HistoryEvent[]): Array<{ at: number; status: StockStatus }> {
  const sorted = [...events]
    .filter((event) => isStockStatus(event.statusAfter))
    .sort((a, b) => a.at - b.at);
  const points: Array<{ at: number; status: StockStatus }> = [];
  for (const event of sorted) {
    const status = event.statusAfter;
    if (!status) continue;
    const prev = points[points.length - 1];
    if (prev && prev.status === status) continue;
    points.push({ at: event.at, status });
  }
  return points;
}

function collectCycles(points: Array<{ at: number; status: StockStatus }>): {
  sufToLow: number[];
  lowToOut: number[];
  sufToOut: number[];
  restocks: number[];
  restockGaps: number[];
} {
  const sufToLow: number[] = [];
  const lowToOut: number[] = [];
  const sufToOut: number[] = [];
  const restocks: number[] = [];
  for (let index = 0; index < points.length - 1; index += 1) {
    const from = points[index].status;
    const to = points[index + 1].status;
    const dur = points[index + 1].at - points[index].at;
    if (dur < 0) continue;
    if (from === "sufficient" && to === "low") sufToLow.push(dur);
    if (from === "low" && to === "out") lowToOut.push(dur);
    if (from === "sufficient" && to === "out") sufToOut.push(dur);
    if ((from === "low" || from === "out") && to === "sufficient") restocks.push(points[index + 1].at);
  }
  const restockGaps: number[] = [];
  for (let index = 1; index < restocks.length; index += 1) {
    restockGaps.push(restocks[index] - restocks[index - 1]);
  }
  return { sufToLow, lowToOut, sufToOut, restocks, restockGaps };
}

function collectChanges(events: HistoryEvent[]): StatusChange[] {
  const sorted = [...events].sort((a, b) => a.at - b.at);
  const changes: StatusChange[] = [];
  let prev: StockStatus | null = null;
  for (const event of sorted) {
    if (!isStockStatus(event.statusAfter)) continue;
    if (prev === event.statusAfter) continue;
    const from: StockStatus | null = isStockStatus(event.statusBefore) ? event.statusBefore : prev;
    if (from !== event.statusAfter) {
      changes.push({ at: event.at, from, to: event.statusAfter, actor: event.actorLabel });
    }
    prev = event.statusAfter;
  }
  return changes;
}

function elapsedMs(
  points: Array<{ at: number; status: StockStatus }>,
  status: StockStatus,
  statusSince: number | null,
  now: number,
): number {
  const last = points[points.length - 1];
  if (last && last.status === status) return Math.max(0, now - last.at);
  if (statusSince != null) return Math.max(0, now - statusSince);
  return 0;
}

function adjustedDays(remainingMs: number, sales: SalesRead, startDate: string): number {
  if (remainingMs <= 0) return 0;
  if (!sales.applied || sales.baselineDaily == null || sales.scale == null) return roundDaysFromMs(remainingMs);
  const units = (remainingMs / MS_PER_DAY) * sales.baselineDaily;
  return walkDays(units, startDate, sales.byDow, sales.scale);
}

function sampleCount(
  prediction: ItemPrediction,
  cycles: { sufToLow: number[]; lowToOut: number[]; sufToOut: number[] },
): number {
  if (prediction.status === "low") return cycles.lowToOut.length;
  if (prediction.daysUntilLow != null && prediction.daysUntilOut != null) {
    return Math.min(cycles.sufToLow.length, cycles.lowToOut.length);
  }
  if (prediction.daysUntilLow != null) return cycles.sufToLow.length;
  return cycles.sufToOut.length;
}

function confidenceFor(samples: number, sales: SalesRead): Confidence {
  if (samples < MIN_CYCLES) return "none";
  const agree = sales.scale != null && sales.scale >= 0.8 && sales.scale <= 1.25;
  let level: Confidence = "low";
  if (samples >= 5 && sales.applied && agree) level = "high";
  else if (samples >= 4 || (sales.applied && agree)) level = "medium";
  if (sales.clamped && level === "high") level = "medium";
  if (sales.clamped && level === "medium") level = "low";
  return level;
}

function roundDays(ms: number | null): number | null {
  if (ms == null) return null;
  return roundDaysFromMs(ms);
}

function roundDaysFromMs(ms: number): number {
  return Math.max(0, Math.round(ms / MS_PER_DAY));
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function datesEnding(end: string, count: number): string[] {
  const dates: string[] = [];
  for (let index = count - 1; index >= 0; index -= 1) dates.push(shiftIsoDate(end, -index));
  return dates;
}

function isLocationStale(now: number, latestReviewAt: number | null, observedSince: number | null): boolean {
  if (latestReviewAt != null) return now - latestReviewAt >= REVIEW_STALE_MS;
  if (observedSince == null) return false;
  return now - observedSince >= REVIEW_STALE_MS;
}

function skipLow(events: HistoryEvent[]): number | null {
  const points = statusPoints(events);
  let at: number | null = null;
  for (let index = 0; index < points.length - 1; index += 1) {
    if (points[index].status === "sufficient" && points[index + 1].status === "out") at = points[index + 1].at;
  }
  for (const event of events) {
    if (event.statusBefore === "sufficient" && event.statusAfter === "out") at = event.at;
  }
  return at;
}

function flipFlop(events: HistoryEvent[]): number | null {
  const points = statusPoints(events).filter((point) => TRACKED.has(point.status));
  const changes: Array<{ at: number; from: string; to: string }> = [];
  for (let index = 0; index < points.length - 1; index += 1) {
    if (points[index].status !== points[index + 1].status) {
      changes.push({ at: points[index + 1].at, from: points[index].status, to: points[index + 1].status });
    }
  }
  let flagged: number | null = null;
  for (let index = 0; index < changes.length; index += 1) {
    const window = changes.filter(
      (change) => change.at >= changes[index].at && change.at - changes[index].at <= FLIP_WINDOW_MS,
    );
    let reversals = 0;
    for (let cursor = 1; cursor < window.length; cursor += 1) {
      if (window[cursor].to === window[cursor - 1].from && window[cursor].from === window[cursor - 1].to) reversals += 1;
    }
    if (reversals >= 2) flagged = window[window.length - 1].at;
  }
  return flagged;
}

function isReceipt(event: HistoryEvent): boolean {
  if (event.purchase === "purchased" || event.purchase === "shipped" || event.purchase === "received") return true;
  if (event.delivery === "shipped") return true;
  const action = (event.action ?? "").toLowerCase();
  if (!action || action.includes("need")) return false;
  return /purchas|ship|receiv|recib|comprad|enviad/.test(action);
}

function outAfterReceipt(events: HistoryEvent[]): number | null {
  const sorted = [...events].sort((a, b) => a.at - b.at);
  let at: number | null = null;
  for (const event of sorted) {
    const becameOut = event.statusAfter === "out" && event.statusBefore !== "out";
    if (!becameOut) continue;
    const sameMoment = isReceipt(event);
    const earlier = sorted.some(
      (other) =>
        other !== event &&
        isReceipt(other) &&
        event.at >= other.at &&
        event.at - other.at <= RECEIPT_WINDOW_MS,
    );
    if (sameMoment || earlier) at = event.at;
  }
  return at;
}

function barcodeMismatches(
  events: HistoryEvent[],
  owners: Map<string, string>,
): Array<{ at: number; barcode: string; otherItemId: string }> {
  const found = new Map<string, { at: number; barcode: string; otherItemId: string }>();
  for (const event of events) {
    if (!event.barcode) continue;
    const owner = owners.get(event.barcode);
    if (!owner || owner === event.itemId) continue;
    found.set(event.barcode, { at: event.at, barcode: event.barcode, otherItemId: owner });
  }
  return [...found.values()];
}
