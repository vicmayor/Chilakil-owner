import type { LocationId } from "@/lib/location";
import { isStockStatus, type StockStatus } from "@/lib/inventory-suggestions";

export type ParsedTeamEvent = {
  locationId: LocationId;
  itemId: string;
  action: string | null;
  statusBefore: StockStatus | null;
  statusAfter: StockStatus | null;
  at: number;
  actorLabel: string | null;
  hasPhoto: boolean;
  barcode: string | null;
};

export type SnapshotItem = {
  itemId: string;
  status: string;
  purchase: string | null;
  delivery: string | null;
  lastUpdatedAt: string | null;
};

export type SnapshotDraft = ParsedTeamEvent & {
  purchase: string | null;
  delivery: string | null;
  dedupeKey: string;
};

const STATUSES = new Set(["unreviewed", "sufficient", "low", "out"]);

/**
 * Team's upcoming events feed. A missing or unreadable body is not an event list.
 * Individual bad rows are skipped so one odd record does not drop the rest.
 */
export function parseInventoryEvents(payload: unknown): { ok: true; events: ParsedTeamEvent[] } | { ok: false; error: string } {
  const list = eventList(payload);
  if (!list) return { ok: false, error: "Inventory events payload has no events array." };
  const events: ParsedTeamEvent[] = [];
  for (const row of list) {
    const parsed = parseOne(row);
    if (parsed) events.push(parsed);
  }
  return { ok: true, events };
}

export function teamEventDedupeKey(event: ParsedTeamEvent): string {
  return [
    "team",
    event.locationId,
    event.itemId,
    String(event.at),
    event.action ?? "",
    event.statusBefore ?? "",
    event.statusAfter ?? "",
    event.barcode ?? "",
  ].join("|");
}

/**
 * Changes between the stored row and the payload just synced.
 * The first time a product is seen, one baseline row records the current status
 * at lastUpdatedAt when Team sent one. An unchanged resync writes nothing.
 */
export function diffSnapshots(input: {
  locationId: LocationId;
  syncedAtMs: number;
  previous: SnapshotItem[];
  next: SnapshotItem[];
}): SnapshotDraft[] {
  const prior = new Map(input.previous.map((item) => [item.itemId, item]));
  const drafts: SnapshotDraft[] = [];
  for (const item of input.next) {
    const prev = prior.get(item.itemId);
    const changed =
      !prev ||
      prev.status !== item.status ||
      (prev.purchase ?? null) !== (item.purchase ?? null) ||
      (prev.delivery ?? null) !== (item.delivery ?? null);
    if (!changed) continue;
    const statusAfter = isStockStatus(item.status) ? item.status : null;
    const statusBefore = prev && isStockStatus(prev.status) ? prev.status : null;
    const at = snapshotAt(item, prev ?? null, input.syncedAtMs);
    const draft: SnapshotDraft = {
      locationId: input.locationId,
      itemId: item.itemId,
      action: null,
      statusBefore: prev ? statusBefore : null,
      statusAfter,
      at,
      actorLabel: null,
      hasPhoto: false,
      barcode: null,
      purchase: item.purchase,
      delivery: item.delivery,
      dedupeKey: "",
    };
    draft.dedupeKey = snapshotDedupeKey(draft);
    drafts.push(draft);
  }
  return drafts;
}

export function snapshotDedupeKey(event: {
  locationId: string;
  itemId: string;
  statusBefore: string | null;
  statusAfter: string | null;
  purchase: string | null;
  delivery: string | null;
  at: number;
}): string {
  return [
    "snap",
    event.locationId,
    event.itemId,
    event.statusBefore ?? "",
    event.statusAfter ?? "",
    event.purchase ?? "",
    event.delivery ?? "",
    String(event.at),
  ].join("|");
}

function eventList(payload: unknown): unknown[] | null {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  if (Array.isArray(record.events)) return record.events;
  if (record.data && typeof record.data === "object") {
    const nested = (record.data as Record<string, unknown>).events;
    if (Array.isArray(nested)) return nested;
  }
  return null;
}

function parseOne(row: unknown): ParsedTeamEvent | null {
  if (!row || typeof row !== "object") return null;
  const record = row as Record<string, unknown>;
  const itemId = text(record.product, 120);
  const locationId = record.location === "glendale" || record.location === "avondale" ? record.location : null;
  const at = parseAt(record.at);
  if (!itemId || !locationId || at == null) return null;
  return {
    locationId,
    itemId,
    action: text(record.action, 80),
    statusBefore: status(record.statusBefore),
    statusAfter: status(record.statusAfter),
    at,
    actorLabel: text(record.actorLabel, 200),
    hasPhoto: record.hasPhoto === true,
    barcode: text(record.barcode, 80),
  };
}

function status(value: unknown): StockStatus | null {
  return typeof value === "string" && STATUSES.has(value) ? (value as StockStatus) : null;
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

function parseAt(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return normalizeEpoch(value);
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^\d+$/.test(trimmed)) return normalizeEpoch(Number(trimmed));
    const parsed = Date.parse(trimmed);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function normalizeEpoch(value: number): number | null {
  if (value <= 0) return null;
  if (value < 1e12) return Math.round(value * 1000);
  return Math.round(value);
}

function snapshotAt(item: SnapshotItem, prev: SnapshotItem | null, syncedAtMs: number): number {
  const nextAt = item.lastUpdatedAt ? Date.parse(item.lastUpdatedAt) : NaN;
  const prevAt = prev?.lastUpdatedAt ? Date.parse(prev.lastUpdatedAt) : NaN;
  if (Number.isFinite(nextAt) && nextAt !== prevAt) return nextAt;
  return syncedAtMs;
}
