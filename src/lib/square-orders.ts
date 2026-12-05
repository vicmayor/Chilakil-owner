import { Prisma } from "@prisma/client";
import { BUSINESS_TZ, phoenixToday, shiftIsoDate } from "@/lib/dates";
import { prisma } from "@/lib/db";
import type { LocationId } from "@/lib/location";

/**
 * Read-only Square Orders pull. Uses the existing per-location token and
 * location id. No new secret is required. The token needs the ORDERS_READ scope.
 * Lines stay on the location that sold them.
 */

const SQUARE_VERSION = "2024-10-17";
const SQUARE_SEARCH = "https://connect.squareup.com/v2/orders/search";

export type SquareLocationConfig = {
  locationId: LocationId;
  token: string;
  squareLocationId: string;
};

export type ParsedSquareLine = {
  squareOrderId: string;
  lineUid: string;
  orderedAt: string;
  itemName: string;
  catalogObjectId: string | null;
  quantity: number;
  grossCents: number | null;
};

export type SalesMapRow = {
  squareName: string;
  itemId: string;
  unitsPerSale: number;
};

export type UsageRow = {
  locationId: LocationId;
  itemId: string;
  date: string;
  quantity: number;
};

type SquareEnv = {
  SQUARE_GLENDALE_ACCESS_TOKEN?: string;
  SQUARE_GLENDALE_LOCATION_ID?: string;
  SQUARE_AVONDALE_ACCESS_TOKEN?: string;
  SQUARE_AVONDALE_LOCATION_ID?: string;
  [key: string]: string | undefined;
};

export function squareLocationConfig(env: SquareEnv = process.env): SquareLocationConfig[] {
  const rows: SquareLocationConfig[] = [];
  const glendaleToken = env.SQUARE_GLENDALE_ACCESS_TOKEN?.trim();
  const glendaleId = env.SQUARE_GLENDALE_LOCATION_ID?.trim();
  const avondaleToken = env.SQUARE_AVONDALE_ACCESS_TOKEN?.trim();
  const avondaleId = env.SQUARE_AVONDALE_LOCATION_ID?.trim();
  if (glendaleToken && glendaleId) {
    rows.push({ locationId: "glendale", token: glendaleToken, squareLocationId: glendaleId });
  }
  if (avondaleToken && avondaleId) {
    rows.push({ locationId: "avondale", token: avondaleToken, squareLocationId: avondaleId });
  }
  return rows;
}

export function squareOrdersConfigured(env: SquareEnv = process.env): boolean {
  return squareLocationConfig(env).length > 0;
}

export function normalizeSquareName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export function parseSquareOrders(payload: unknown): ParsedSquareLine[] {
  const orders = orderList(payload);
  const lines: ParsedSquareLine[] = [];
  for (const order of orders) {
    if (!order || typeof order !== "object") continue;
    const record = order as Record<string, unknown>;
    const orderId = text(record.id, 80);
    const closedAt = text(record.closed_at, 40) ?? text(record.created_at, 40);
    if (!orderId || !closedAt || Number.isNaN(Date.parse(closedAt))) continue;
    const sold = Array.isArray(record.line_items) ? record.line_items : [];
    sold.forEach((line, index) => {
      const parsed = parseLine(line, orderId, closedAt, index, 1);
      if (parsed) lines.push(parsed);
    });
    const returns = Array.isArray(record.returns) ? record.returns : [];
    returns.forEach((entry, returnIndex) => {
      if (!entry || typeof entry !== "object") return;
      const returnLines = (entry as Record<string, unknown>).return_line_items;
      if (!Array.isArray(returnLines)) return;
      returnLines.forEach((line, index) => {
        const parsed = parseLine(line, orderId, closedAt, returnIndex * 1000 + index, -1);
        if (parsed) lines.push(parsed);
      });
    });
  }
  return lines;
}

/** Map Square item names to inventory products. Each location's lines stay on that location. */
export function usageByInventoryItem(input: {
  lines: Array<{ locationId: LocationId; phoenixDate: string; itemName: string; quantity: number }>;
  maps: SalesMapRow[];
}): UsageRow[] {
  const maps = new Map<string, SalesMapRow[]>();
  for (const row of input.maps) {
    const key = normalizeSquareName(row.squareName);
    const list = maps.get(key);
    if (list) list.push(row);
    else maps.set(key, [row]);
  }
  const totals = new Map<string, UsageRow>();
  for (const line of input.lines) {
    const linked = maps.get(normalizeSquareName(line.itemName));
    if (!linked) continue;
    for (const map of linked) {
      const quantity = line.quantity * map.unitsPerSale;
      if (!Number.isFinite(quantity) || quantity === 0) continue;
      const key = `${line.locationId}|${map.itemId}|${line.phoenixDate}`;
      const existing = totals.get(key);
      if (existing) existing.quantity += quantity;
      else {
        totals.set(key, {
          locationId: line.locationId,
          itemId: map.itemId,
          date: line.phoenixDate,
          quantity,
        });
      }
    }
  }
  return [...totals.values()];
}

export function phoenixDateFromInstant(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: BUSINESS_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

export type SquareSyncResult = {
  ok: boolean;
  connected: boolean;
  counts: { locationId: LocationId; lines: number }[];
  error?: string;
};

export async function syncSquareOrderLines(options?: {
  env?: SquareEnv;
  fetchImpl?: typeof fetch;
  now?: Date;
}): Promise<SquareSyncResult> {
  const configs = squareLocationConfig(options?.env ?? process.env);
  if (configs.length === 0) return { ok: false, connected: false, counts: [] };
  const fetchImpl = options?.fetchImpl ?? fetch;
  const now = options?.now ?? new Date();
  const today = phoenixToday(now);
  const counts: { locationId: LocationId; lines: number }[] = [];
  const errors: string[] = [];

  for (const config of configs) {
    try {
      const state = await prisma.squareLineSyncState.findUnique({ where: { locationId: config.locationId } });
      const start = state?.coveredThrough ? shiftIsoDate(state.coveredThrough, -1) : shiftIsoDate(today, -28);
      const lines = await searchOrders(config, start, today, fetchImpl);
      let written = 0;
      for (const line of lines) {
        const phoenixDate = phoenixDateFromInstant(line.orderedAt);
        await prisma.squareOrderLine.upsert({
          where: {
            locationId_squareOrderId_lineUid: {
              locationId: config.locationId,
              squareOrderId: line.squareOrderId,
              lineUid: line.lineUid,
            },
          },
          create: {
            locationId: config.locationId,
            squareOrderId: line.squareOrderId,
            lineUid: line.lineUid,
            orderedAt: new Date(line.orderedAt),
            phoenixDate,
            itemName: line.itemName,
            catalogObjectId: line.catalogObjectId,
            quantity: new Prisma.Decimal(line.quantity.toFixed(3)),
            grossCents: line.grossCents,
          },
          update: {
            orderedAt: new Date(line.orderedAt),
            phoenixDate,
            itemName: line.itemName,
            catalogObjectId: line.catalogObjectId,
            quantity: new Prisma.Decimal(line.quantity.toFixed(3)),
            grossCents: line.grossCents,
            syncedAt: now,
          },
        });
        written += 1;
      }
      await prisma.squareLineSyncState.upsert({
        where: { locationId: config.locationId },
        create: { locationId: config.locationId, lastSuccessAt: now, lastError: null, coveredThrough: today },
        update: { lastSuccessAt: now, lastError: null, coveredThrough: today },
      });
      counts.push({ locationId: config.locationId, lines: written });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Couldn't sync Square orders.";
      errors.push(message);
      await prisma.squareLineSyncState.upsert({
        where: { locationId: config.locationId },
        create: { locationId: config.locationId, lastError: message },
        update: { lastError: message },
      });
    }
  }

  return {
    ok: errors.length === 0,
    connected: true,
    counts,
    error: errors[0],
  };
}

async function searchOrders(
  config: SquareLocationConfig,
  startDate: string,
  endDate: string,
  fetchImpl: typeof fetch,
): Promise<ParsedSquareLine[]> {
  const lines: ParsedSquareLine[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 20; page += 1) {
    const response = await fetchImpl(SQUARE_SEARCH, {
      method: "POST",
      headers: {
        authorization: `Bearer ${config.token}`,
        "content-type": "application/json",
        "square-version": SQUARE_VERSION,
      },
      body: JSON.stringify({
        location_ids: [config.squareLocationId],
        limit: 200,
        cursor,
        query: {
          filter: {
            state_filter: { states: ["COMPLETED"] },
            date_time_filter: {
              closed_at: {
                start_at: `${startDate}T00:00:00-07:00`,
                end_at: `${endDate}T23:59:59-07:00`,
              },
            },
          },
          sort: { sort_field: "CLOSED_AT", sort_order: "ASC" },
        },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    if (response.status === 401 || response.status === 403) {
      throw new Error(`Square rejected the ${config.locationId} token (${response.status}). ORDERS_READ is required.`);
    }
    if (!response.ok) throw new Error(`Square orders returned ${response.status} for ${config.locationId}.`);
    const payload = (await response.json()) as { orders?: unknown; cursor?: unknown };
    lines.push(...parseSquareOrders(payload));
    cursor = typeof payload.cursor === "string" && payload.cursor ? payload.cursor : undefined;
    if (!cursor) break;
  }
  return lines;
}

function orderList(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];
  const orders = (payload as Record<string, unknown>).orders;
  return Array.isArray(orders) ? orders : [];
}

function parseLine(
  line: unknown,
  orderId: string,
  closedAt: string,
  index: number,
  sign: 1 | -1,
): ParsedSquareLine | null {
  if (!line || typeof line !== "object") return null;
  const record = line as Record<string, unknown>;
  const itemName = text(record.name, 200);
  if (!itemName) return null;
  const quantity = Number(record.quantity ?? "1");
  if (!Number.isFinite(quantity) || quantity === 0) return null;
  const uid = text(record.uid, 80) ?? text(record.source_line_item_uid, 80) ?? `${sign < 0 ? "return" : "line"}-${index}`;
  const money = record.gross_sales_money ?? record.total_money;
  const amount =
    money && typeof money === "object" && typeof (money as { amount?: unknown }).amount === "number"
      ? (money as { amount: number }).amount
      : null;
  return {
    squareOrderId: orderId,
    lineUid: sign < 0 ? `return-${uid}` : uid,
    orderedAt: closedAt,
    itemName,
    catalogObjectId: text(record.catalog_object_id, 80),
    quantity: sign * quantity,
    grossCents: amount == null ? null : sign * amount,
  };
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}
