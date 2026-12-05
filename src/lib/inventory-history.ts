import { prisma } from "@/lib/db";
import {
  diffSnapshots,
  parseInventoryEvents,
  teamEventDedupeKey,
  type ParsedTeamEvent,
  type SnapshotDraft,
  type SnapshotItem,
} from "@/lib/inventory-events";
import type { LocationId } from "@/lib/location";
import { TeamInventoryApiError, type TeamInventoryClient, type TeamInventoryLocationQuery } from "@/lib/team-inventory-client";
import type { MappedInventoryReport } from "@/lib/team-inventory-mapper";

const LOCATIONS: LocationId[] = ["glendale", "avondale"];

export type StoredInventorySnapshot = SnapshotItem & { locationId: string };

/**
 * Prefer Team inventory-events. A 404 (or a client that cannot call the route)
 * records status changes from this sync instead. Other event errors also fall
 * back to snapshots so a blip does not erase the change, without marking the
 * endpoint missing. Inventory rows are already saved before this runs.
 */
export async function recordInventoryHistory(input: {
  client: TeamInventoryClient | null | undefined;
  requested: TeamInventoryLocationQuery;
  report: MappedInventoryReport;
  previous: StoredInventorySnapshot[];
  syncedAt: Date;
}): Promise<{ source: "team-events" | "snapshots"; written: number }> {
  const locations = input.requested === "all" ? LOCATIONS : [input.requested];
  const pulled = await pullTeamEvents(input.client, input.requested, locations);
  if (pulled.mode === "events") {
    const written = await storeTeamEvents(pulled.events);
    await saveCursors(locations, pulled.events, "team-events");
    return { source: "team-events", written };
  }

  const drafts = snapshotDrafts(input.report, input.requested, input.previous, input.syncedAt.getTime());
  const written = await storeSnapshotDrafts(drafts);
  if (pulled.mode === "missing") await markMissing(locations);
  return { source: "snapshots", written };
}

export async function loadInventorySnapshot(
  report: MappedInventoryReport,
  requested: TeamInventoryLocationQuery,
): Promise<StoredInventorySnapshot[]> {
  const ids = report.locations
    .filter((block) => requested === "all" || block.location === requested)
    .map((block) => block.location);
  if (ids.length === 0) return [];
  const rows = await prisma.teamInventoryItem.findMany({
    where: { locationId: { in: ids } },
    select: {
      locationId: true,
      itemId: true,
      status: true,
      purchase: true,
      deliveryStatus: true,
      lastUpdatedAt: true,
    },
  });
  return rows.map((row) => ({
    locationId: row.locationId,
    itemId: row.itemId,
    status: row.status,
    purchase: row.purchase,
    delivery: row.deliveryStatus,
    lastUpdatedAt: row.lastUpdatedAt,
  }));
}

async function pullTeamEvents(
  client: TeamInventoryClient | null | undefined,
  requested: TeamInventoryLocationQuery,
  locations: LocationId[],
): Promise<{ mode: "events"; events: ParsedTeamEvent[] } | { mode: "missing" | "fallback" }> {
  if (!client?.fetchEvents) return { mode: "missing" };
  const cursors = await prisma.inventoryEventCursor.findMany({ where: { locationId: { in: locations } } });
  const since = cursors.length === 0 ? 0 : Math.min(...cursors.map((row) => Number(row.cursorMs)));
  try {
    const payload = await client.fetchEvents(requested, since);
    const parsed = parseInventoryEvents(payload);
    if (!parsed.ok) return { mode: "fallback" };
    return { mode: "events", events: parsed.events.filter((event) => locations.includes(event.locationId)) };
  } catch (error) {
    if (error instanceof TeamInventoryApiError && (error.status === 404 || error.status === 405)) {
      return { mode: "missing" };
    }
    console.error("Inventory events were not read", error instanceof Error ? error.message : "unknown");
    return { mode: "fallback" };
  }
}

function snapshotDrafts(
  report: MappedInventoryReport,
  requested: TeamInventoryLocationQuery,
  previous: StoredInventorySnapshot[],
  syncedAtMs: number,
): SnapshotDraft[] {
  const drafts: SnapshotDraft[] = [];
  for (const block of report.locations) {
    if (requested !== "all" && block.location !== requested) continue;
    const prior = previous.filter((row) => row.locationId === block.location);
    drafts.push(
      ...diffSnapshots({
        locationId: block.location,
        syncedAtMs,
        previous: prior,
        next: block.items.map((item) => ({
          itemId: item.itemId,
          status: item.status,
          purchase: item.purchase,
          delivery: item.deliveryStatus,
          lastUpdatedAt: item.lastUpdatedAt,
        })),
      }),
    );
  }
  return drafts;
}

async function storeTeamEvents(events: ParsedTeamEvent[]): Promise<number> {
  if (events.length === 0) return 0;
  const rows = events.map((event) => ({
    locationId: event.locationId,
    itemId: event.itemId,
    source: "team-event",
    action: event.action,
    statusBefore: event.statusBefore,
    statusAfter: event.statusAfter,
    purchase: null,
    delivery: null,
    at: new Date(event.at),
    actorLabel: event.actorLabel,
    hasPhoto: event.hasPhoto,
    barcode: event.barcode,
    dedupeKey: teamEventDedupeKey(event),
  }));
  return insertFresh(rows);
}

async function storeSnapshotDrafts(drafts: SnapshotDraft[]): Promise<number> {
  if (drafts.length === 0) return 0;
  const rows = drafts.map((draft) => ({
    locationId: draft.locationId,
    itemId: draft.itemId,
    source: "sync-snapshot",
    action: draft.action,
    statusBefore: draft.statusBefore,
    statusAfter: draft.statusAfter,
    purchase: draft.purchase,
    delivery: draft.delivery,
    at: new Date(draft.at),
    actorLabel: null,
    hasPhoto: false,
    barcode: null,
    dedupeKey: draft.dedupeKey,
  }));
  return insertFresh(rows);
}

async function insertFresh(
  rows: Array<{
    locationId: string;
    itemId: string;
    source: string;
    action: string | null;
    statusBefore: string | null;
    statusAfter: string | null;
    purchase: string | null;
    delivery: string | null;
    at: Date;
    actorLabel: string | null;
    hasPhoto: boolean;
    barcode: string | null;
    dedupeKey: string;
  }>,
): Promise<number> {
  const keys = rows.map((row) => row.dedupeKey);
  const existing = await prisma.inventoryStatusEvent.findMany({
    where: { dedupeKey: { in: keys } },
    select: { dedupeKey: true },
  });
  const seen = new Set(existing.map((row) => row.dedupeKey));
  const fresh = rows.filter((row) => !seen.has(row.dedupeKey));
  if (fresh.length === 0) return 0;
  await prisma.inventoryStatusEvent.createMany({ data: fresh });
  const barcodes = fresh.filter((row) => row.barcode);
  for (const row of barcodes) {
    if (!row.barcode) continue;
    await prisma.inventoryKnownBarcode.upsert({
      where: { itemId_barcode: { itemId: row.itemId, barcode: row.barcode } },
      create: {
        itemId: row.itemId,
        barcode: row.barcode,
        seenCount: 1,
        firstSeenAt: row.at,
        lastSeenAt: row.at,
      },
      update: { seenCount: { increment: 1 }, lastSeenAt: row.at },
    });
  }
  return fresh.length;
}

async function saveCursors(locations: LocationId[], events: ParsedTeamEvent[], source: string): Promise<void> {
  for (const locationId of locations) {
    const times = events.filter((event) => event.locationId === locationId).map((event) => event.at);
    const current = await prisma.inventoryEventCursor.findUnique({ where: { locationId } });
    const previous = current ? Number(current.cursorMs) : 0;
    const next = times.length ? Math.max(previous, ...times) : previous;
    await prisma.inventoryEventCursor.upsert({
      where: { locationId },
      create: { locationId, cursorMs: BigInt(next), source },
      update: { cursorMs: BigInt(next), source },
    });
  }
}

async function markMissing(locations: LocationId[]): Promise<void> {
  for (const locationId of locations) {
    const current = await prisma.inventoryEventCursor.findUnique({ where: { locationId } });
    if (current?.source === "team-events") continue;
    await prisma.inventoryEventCursor.upsert({
      where: { locationId },
      create: { locationId, cursorMs: BigInt(0), source: "missing" },
      update: { source: "missing" },
    });
  }
}
