import { phoenixSunday, shiftIsoDate } from "@/lib/dates";
import type { LocationId } from "@/lib/location";
import type { SalesRecord } from "@/lib/sales-view";

/**
 * Pure builders for the Concepto 2 screens (Inicio and Ventas).
 * Every figure is per location. A total across Glendale and Avondale only
 * exists when both are in scope ("Todos") and the screen labels it Combinado.
 * Weeks run Sunday–Saturday, Phoenix dates.
 */

export type ChannelId = "in_store" | "doordash" | "ubereats" | "grubhub";
export const CHANNELS: ChannelId[] = ["in_store", "doordash", "ubereats", "grubhub"];

export type ChannelLine = { channel: ChannelId; gross: number; orders: number | null; share: number };

export type LocationNet = { locationId: LocationId; net: number | null };

export type DayFigures = {
  date: string;
  net: number;
  gross: number;
  orders: number;
  discounts: number;
  refunds: number;
  tips: number;
  tax: number | null;
  newCustomers: number | null;
  returningCustomers: number | null;
  identifiedCustomers: number | null;
  channels: ChannelLine[];
  byLocation: LocationNet[];
  sample: boolean;
  /** True when every location in scope reported this day. */
  complete: boolean;
};

export type HomeSales = {
  date: string | null;
  isToday: boolean;
  day: DayFigures | null;
  /** Same weekday one week earlier. */
  previous: DayFigures | null;
  change: number | null;
  last7: Array<{ date: string; net: number | null }>;
  last7Total: number;
  latestImportAt: string | null;
};

export type WeekSales = {
  start: string;
  end: string;
  bars: Array<{ date: string; net: number | null }>;
  net: number;
  orders: number;
  averageTicket: number | null;
  bestDate: string | null;
  /** Previous week over the same weekdays that have data this week. */
  previousNet: number;
  change: number | null;
  newCustomers: number | null;
  returningCustomers: number | null;
  identifiedCustomers: number | null;
  days: Array<{ date: string; day: DayFigures; change: number | null }>;
  byLocation: LocationNet[];
};

export function featuredDate(records: SalesRecord[], ids: LocationId[], today: string): string | null {
  const allowed = new Set(ids);
  let latest: string | null = null;
  for (const record of records) {
    if (!allowed.has(record.locationId) || record.date > today) continue;
    if (!latest || record.date > latest) latest = record.date;
  }
  return latest;
}

export function dayFigures(records: SalesRecord[], ids: LocationId[], date: string): DayFigures | null {
  const rows = ids
    .map((id) => records.find((record) => record.locationId === id && record.date === date) ?? null);
  const present = rows.filter((row): row is SalesRecord => row != null);
  if (present.length === 0) return null;

  const grossByChannel: Record<ChannelId, number | null> = {
    in_store: sumKnown(present.map((row) => row.inStoreGross)),
    doordash: sumKnown(present.map((row) => row.doorDashGross)),
    ubereats: sumKnown(present.map((row) => row.uberEatsGross)),
    grubhub: sumKnown(present.map((row) => row.grubhubGross)),
  };
  const ordersByChannel: Record<ChannelId, number | null> = {
    in_store: sumKnown(present.map((row) => row.inStoreOrders)),
    doordash: sumKnown(present.map((row) => row.doorDashOrders)),
    ubereats: sumKnown(present.map((row) => row.uberEatsOrders)),
    grubhub: sumKnown(present.map((row) => row.grubhubOrders)),
  };
  const channelTotal = CHANNELS.reduce((sum, channel) => sum + (grossByChannel[channel] ?? 0), 0);
  const channels = CHANNELS.flatMap((channel) => {
    const gross = grossByChannel[channel];
    if (gross == null) return [];
    return [
      {
        channel,
        gross: round2(gross),
        orders: ordersByChannel[channel],
        share: channelTotal > 0 ? gross / channelTotal : 0,
      },
    ];
  });

  return {
    date,
    net: round2(sum(present.map((row) => row.netSales))),
    gross: round2(sum(present.map((row) => row.grossSales))),
    orders: sum(present.map((row) => row.orderCount)),
    discounts: round2(sum(present.map((row) => row.discounts))),
    refunds: round2(sum(present.map((row) => row.refunds))),
    tips: round2(sum(present.map((row) => row.tips))),
    tax: sumKnown(present.map((row) => row.tax)),
    newCustomers: sumEvery(present.map((row) => row.newCustomers)),
    returningCustomers: sumEvery(present.map((row) => row.returningCustomers)),
    identifiedCustomers: sumEvery(present.map((row) => row.identifiedCustomers)),
    channels,
    byLocation: ids.map((id, index) => ({ locationId: id, net: rows[index]?.netSales ?? null })),
    sample: present.some((row) => row.source === "sample"),
    complete: present.length === ids.length,
  };
}

export function buildHomeSales(records: SalesRecord[], ids: LocationId[], today: string): HomeSales {
  const date = featuredDate(records, ids, today);
  const latestImport = latestImportAt(records, ids);
  if (!date) {
    return { date: null, isToday: false, day: null, previous: null, change: null, last7: [], last7Total: 0, latestImportAt: latestImport };
  }
  const day = dayFigures(records, ids, date);
  const previous = dayFigures(records, ids, shiftIsoDate(date, -7));
  const last7 = Array.from({ length: 7 }, (_, index) => {
    const d = shiftIsoDate(date, index - 6);
    return { date: d, net: dayFigures(records, ids, d)?.net ?? null };
  });
  return {
    date,
    isToday: date === today,
    day,
    previous,
    change: day && previous ? change(day.net, previous.net) : null,
    last7,
    last7Total: round2(sum(last7.map((bar) => bar.net ?? 0))),
    latestImportAt: latestImport,
  };
}

export function buildWeekSales(records: SalesRecord[], ids: LocationId[], anchor: string): WeekSales {
  const start = phoenixSunday(anchor);
  const end = shiftIsoDate(start, 6);
  const dates = Array.from({ length: 7 }, (_, index) => shiftIsoDate(start, index));
  const figures = dates.map((date) => (date <= anchor ? dayFigures(records, ids, date) : null));
  const withData = figures.filter((day): day is DayFigures => day != null);
  const net = round2(sum(withData.map((day) => day.net)));
  const orders = sum(withData.map((day) => day.orders));

  let previousNet = 0;
  for (const day of withData) {
    previousNet += dayFigures(records, ids, shiftIsoDate(day.date, -7))?.net ?? 0;
  }
  previousNet = round2(previousNet);

  let bestDate: string | null = null;
  let best = -Infinity;
  for (const day of withData) {
    if (day.net > best) {
      best = day.net;
      bestDate = day.date;
    }
  }

  return {
    start,
    end,
    bars: dates.map((date, index) => ({ date, net: figures[index]?.net ?? null })),
    net,
    orders,
    averageTicket: orders > 0 ? net / orders : null,
    bestDate,
    previousNet,
    change: change(net, previousNet),
    newCustomers: sumKnown(withData.map((day) => day.newCustomers)),
    returningCustomers: sumKnown(withData.map((day) => day.returningCustomers)),
    identifiedCustomers: sumKnown(withData.map((day) => day.identifiedCustomers)),
    days: [...withData].reverse().map((day) => {
      const prior = dayFigures(records, ids, shiftIsoDate(day.date, -7));
      return { date: day.date, day, change: prior ? change(day.net, prior.net) : null };
    }),
    byLocation: ids.map((id) => {
      const rows = records.filter(
        (record) => record.locationId === id && record.date >= start && record.date <= anchor,
      );
      return { locationId: id, net: rows.length ? round2(sum(rows.map((row) => row.netSales))) : null };
    }),
  };
}

export function change(current: number, previous: number): number | null {
  if (!(previous > 0)) return null;
  return (current - previous) / previous;
}

/** Labor target for "Ventas vs. nómina": 30% of net sales for Glendale, Avondale and Todos. */
export const LABOR_TARGET = 0.3;

/** Labor as a share of net sales. Null when there are no sales or no payroll. */
export function laborShare(labor: number, net: number): number | null {
  if (!(net > 0) || !(labor > 0)) return null;
  return labor / net;
}

export function latestImportAt(records: SalesRecord[], ids: LocationId[]): string | null {
  const allowed = new Set(ids);
  let latest: string | null = null;
  for (const record of records) {
    if (!allowed.has(record.locationId)) continue;
    if (!latest || record.importedAt > latest) latest = record.importedAt;
  }
  return latest;
}

function sum(values: number[]): number {
  return values.reduce((acc, value) => acc + value, 0);
}

/** Sum what was reported. Nothing reported stays null, not zero. */
function sumKnown(values: Array<number | null>): number | null {
  const present = values.filter((value): value is number => value != null);
  return present.length ? sum(present) : null;
}

/** Only when every part reported a number. */
function sumEvery(values: Array<number | null>): number | null {
  if (values.length === 0 || values.some((value) => value == null)) return null;
  return sum(values as number[]);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
