import test from "node:test";
import assert from "node:assert/strict";
import { shiftIsoDate } from "./dates";
import {
  barcodeOwnersFromCounts,
  detectAnomalies,
  hasEstimate,
  MS_PER_DAY,
  predictItem,
  quotedLowDays,
  quotedOutDays,
  readSales,
  selectHistory,
  suggestionsForLocations,
  walkDays,
  weekdayIndex,
  type HistoryEvent,
} from "./inventory-suggestions";

const DAY = MS_PER_DAY;

function event(partial: Partial<HistoryEvent> & Pick<HistoryEvent, "at" | "statusAfter">): HistoryEvent {
  return {
    itemId: partial.itemId ?? "totopos",
    source: partial.source ?? "sync-snapshot",
    at: partial.at,
    statusBefore: partial.statusBefore ?? null,
    statusAfter: partial.statusAfter,
    purchase: partial.purchase ?? null,
    delivery: partial.delivery ?? null,
    action: partial.action ?? null,
    barcode: partial.barcode ?? null,
    actorLabel: partial.actorLabel ?? null,
  };
}

test("two completed cycles estimate days until low and out without a fake decimal", () => {
  const t0 = Date.parse("2026-10-01T15:00:00Z");
  const events = [
    event({ at: t0, statusBefore: null, statusAfter: "sufficient" }),
    event({ at: t0 + 6 * DAY, statusBefore: "sufficient", statusAfter: "low" }),
    event({ at: t0 + 8 * DAY, statusBefore: "low", statusAfter: "out" }),
    event({ at: t0 + 9 * DAY, statusBefore: "out", statusAfter: "sufficient" }),
    event({ at: t0 + 15 * DAY, statusBefore: "sufficient", statusAfter: "low" }),
    event({ at: t0 + 17 * DAY, statusBefore: "low", statusAfter: "out" }),
    event({ at: t0 + 18 * DAY, statusBefore: "out", statusAfter: "sufficient" }),
  ];
  const now = t0 + 20 * DAY;
  const prediction = predictItem({
    locationId: "glendale",
    itemId: "totopos",
    status: "sufficient",
    statusSince: t0 + 18 * DAY,
    events,
    sales: null,
    now,
    today: "2026-10-21",
  });

  assert.equal(prediction.insufficient, false);
  assert.equal(prediction.daysUntilLow, 4);
  assert.equal(prediction.daysUntilOut, 6);
  assert.equal(prediction.confidence, "low");
  assert.equal(prediction.cycles.sufficientToLow, 2);
  assert.equal(prediction.cycles.lowToOut, 2);
  assert.equal(prediction.cycles.avgSufficientDays, 6);
  assert.equal(prediction.cycles.avgLowDays, 2);
  assert.equal(prediction.cycles.restockGaps, 1);
  assert.equal(prediction.cycles.avgRestockDays, 9);
  assert.equal(prediction.cycles.daysInStatus, 2);
  assert.equal(prediction.sales.applied, false);
  assert.equal(quotedOutDays(prediction), 6);
  assert.equal(hasEstimate(prediction), true);
});

test("one cycle is not enough history and does not invent a number", () => {
  const t0 = Date.parse("2026-10-01T15:00:00Z");
  const prediction = predictItem({
    locationId: "glendale",
    itemId: "totopos",
    status: "sufficient",
    statusSince: t0,
    events: [
      event({ at: t0, statusAfter: "sufficient" }),
      event({ at: t0 + 6 * DAY, statusBefore: "sufficient", statusAfter: "low" }),
      event({ at: t0 + 7 * DAY, statusBefore: "low", statusAfter: "sufficient" }),
    ],
    sales: null,
    now: t0 + 8 * DAY,
    today: "2026-10-09",
  });

  assert.equal(prediction.insufficient, true);
  assert.equal(prediction.daysUntilLow, null);
  assert.equal(prediction.daysUntilOut, null);
  assert.equal(prediction.confidence, "none");
  assert.equal(quotedOutDays(prediction), null);
  assert.equal(quotedLowDays(prediction), null);
  assert.equal(hasEstimate(prediction), false);
});

test("an unreviewed product and an item already out do not get a run-out number", () => {
  const now = Date.parse("2026-12-05T18:00:00Z");
  const unreviewed = predictItem({
    locationId: "avondale",
    itemId: "crema",
    status: "unreviewed",
    statusSince: null,
    events: [],
    sales: null,
    now,
    today: "2026-12-05",
  });
  const out = predictItem({
    locationId: "avondale",
    itemId: "huevo",
    status: "out",
    statusSince: now - DAY,
    events: [event({ itemId: "huevo", at: now - DAY, statusBefore: "low", statusAfter: "out" })],
    sales: null,
    now,
    today: "2026-12-05",
  });
  assert.equal(unreviewed.insufficient, true);
  assert.equal(unreviewed.daysUntilLow, null);
  assert.equal(out.alreadyOut, true);
  assert.equal(hasEstimate(out), false);
  assert.equal(quotedOutDays(out), null);
});

test("Glendale and Avondale keep separate predictions and are never averaged", () => {
  const t0 = Date.parse("2026-09-01T15:00:00Z");
  function cycles(days: number, itemId: string): HistoryEvent[] {
    return [
      event({ itemId, at: t0, statusAfter: "sufficient" }),
      event({ itemId, at: t0 + days * DAY, statusBefore: "sufficient", statusAfter: "low" }),
      event({ itemId, at: t0 + (days + 1) * DAY, statusBefore: "low", statusAfter: "sufficient" }),
      event({ itemId, at: t0 + (2 * days + 1) * DAY, statusBefore: "sufficient", statusAfter: "low" }),
      event({ itemId, at: t0 + (2 * days + 2) * DAY, statusBefore: "low", statusAfter: "sufficient" }),
    ];
  }
  const now = t0 + (8 + 2) * DAY;
  const blocks = suggestionsForLocations([
    {
      locationId: "glendale",
      now,
      today: "2026-09-20",
      observedSince: t0,
      latestReviewAt: now,
      barcodeOwners: new Map(),
      items: [
        {
          itemId: "totopos",
          status: "sufficient",
          statusSince: t0 + 10 * DAY,
          touchedAt: now,
          sales: null,
        },
      ],
      events: cycles(4, "totopos"),
    },
    {
      locationId: "avondale",
      now,
      today: "2026-09-20",
      observedSince: t0,
      latestReviewAt: now,
      barcodeOwners: new Map(),
      items: [
        {
          itemId: "totopos",
          status: "sufficient",
          statusSince: t0 + 22 * DAY,
          touchedAt: now,
          sales: null,
        },
      ],
      events: cycles(10, "totopos"),
    },
  ]);

  assert.equal(blocks.length, 2);
  assert.deepEqual(
    blocks.map((block) => block.locationId),
    ["glendale", "avondale"],
  );
  const glendale = blocks[0].predictions[0];
  const avondale = blocks[1].predictions[0];
  assert.equal(glendale.daysUntilLow, 4);
  assert.equal(avondale.daysUntilLow, 10);
  assert.notEqual(glendale.daysUntilLow, avondale.daysUntilLow);
  assert.equal("combined" in glendale, false);
  assert.equal(blocks.some((block) => block.locationId === ("all" as string)), false);
});

test("team events replace snapshot history for the same product", () => {
  const t0 = Date.parse("2026-10-01T15:00:00Z");
  const selected = selectHistory([
    event({ source: "sync-snapshot", at: t0, statusAfter: "sufficient" }),
    event({ source: "sync-snapshot", at: t0 + 2 * DAY, statusBefore: "sufficient", statusAfter: "low" }),
    event({ source: "team-event", at: t0, statusAfter: "sufficient" }),
    event({ source: "team-event", at: t0 + 9 * DAY, statusBefore: "sufficient", statusAfter: "low" }),
    event({ source: "team-event", at: t0 + 10 * DAY, statusBefore: "low", statusAfter: "sufficient" }),
    event({ source: "team-event", at: t0 + 19 * DAY, statusBefore: "sufficient", statusAfter: "low" }),
    event({ source: "team-event", at: t0 + 20 * DAY, statusBefore: "low", statusAfter: "sufficient" }),
  ]);
  assert.equal(selected.every((row) => row.source === "team-event"), true);
  const prediction = predictItem({
    locationId: "glendale",
    itemId: "totopos",
    status: "sufficient",
    statusSince: t0 + 20 * DAY,
    events: selected,
    sales: null,
    now: t0 + 20 * DAY,
    today: "2026-10-21",
  });
  assert.equal(prediction.cycles.avgSufficientDays, 9);
  assert.notEqual(prediction.cycles.avgSufficientDays, 2);
});

test("faster recent sales shorten the status estimate, and weekday pace is not flat", () => {
  const t0 = Date.parse("2026-10-01T15:00:00Z");
  const events = [
    event({ at: t0, statusAfter: "sufficient" }),
    event({ at: t0 + 6 * DAY, statusBefore: "sufficient", statusAfter: "low" }),
    event({ at: t0 + 8 * DAY, statusBefore: "low", statusAfter: "out" }),
    event({ at: t0 + 9 * DAY, statusBefore: "out", statusAfter: "sufficient" }),
    event({ at: t0 + 15 * DAY, statusBefore: "sufficient", statusAfter: "low" }),
    event({ at: t0 + 17 * DAY, statusBefore: "low", statusAfter: "out" }),
    event({ at: t0 + 18 * DAY, statusBefore: "out", statusAfter: "sufficient" }),
  ];
  const today = "2026-11-29";
  const sales: { date: string; quantity: number }[] = [];
  for (let index = 0; index < 28; index += 1) {
    const date = shiftIsoDate("2026-11-01", index);
    sales.push({ date, quantity: index >= 21 ? 20 : 10 });
  }
  const plain = predictItem({
    locationId: "glendale",
    itemId: "totopos",
    status: "sufficient",
    statusSince: t0 + 18 * DAY,
    events,
    sales: null,
    now: t0 + 20 * DAY,
    today,
  });
  const weighted = predictItem({
    locationId: "glendale",
    itemId: "totopos",
    status: "sufficient",
    statusSince: t0 + 18 * DAY,
    events,
    sales,
    now: t0 + 20 * DAY,
    today,
  });
  assert.equal(plain.daysUntilLow, 4);
  assert.equal(weighted.sales.applied, true);
  assert.equal(weighted.sales.trend, "up");
  assert.ok(weighted.daysUntilLow != null && weighted.daysUntilLow < plain.daysUntilLow);
  assert.equal(walkDays(40, "2026-11-29", [10, 10, 10, 10, 10, 10, 10], 2), 2);

  const heavy = weekdayIndex("2026-11-02");
  const byDow = [1, 1, 1, 1, 1, 1, 1];
  byDow[heavy] = 30;
  const startHeavy = "2026-11-02";
  const startLight = shiftIsoDate(startHeavy, 1);
  assert.notEqual(weekdayIndex(startHeavy), weekdayIndex(startLight));
  assert.ok(walkDays(30, startHeavy, byDow, 1) < walkDays(30, startLight, byDow, 1));
  const stats = readSales(sales, today);
  assert.ok(stats.baselineDaily != null && stats.recentDaily != null && stats.recentDaily > stats.baselineDaily);
});

test("sufficient to out with no low step is an anomaly, and a normal low step is not", () => {
  const t0 = Date.parse("2026-11-01T15:00:00Z");
  const skipped = detectAnomalies({
    locationId: "glendale",
    now: t0 + DAY,
    observedSince: t0,
    latestReviewAt: t0 + DAY,
    items: [{ itemId: "totopos", status: "out", touchedAt: t0 + DAY }],
    barcodeOwners: new Map(),
    events: [
      event({ at: t0, statusAfter: "sufficient" }),
      event({ at: t0 + 3 * 60 * 60 * 1000, statusBefore: "sufficient", statusAfter: "out" }),
    ],
  });
  assert.equal(skipped.some((row) => row.kind === "skip_low" && row.itemId === "totopos"), true);

  const stepped = detectAnomalies({
    locationId: "glendale",
    now: t0 + DAY,
    observedSince: t0,
    latestReviewAt: t0 + DAY,
    items: [{ itemId: "totopos", status: "out", touchedAt: t0 + DAY }],
    barcodeOwners: new Map(),
    events: [
      event({ at: t0, statusAfter: "sufficient" }),
      event({ at: t0 + 60 * 60 * 1000, statusBefore: "sufficient", statusAfter: "low" }),
      event({ at: t0 + 2 * 60 * 60 * 1000, statusBefore: "low", statusAfter: "out" }),
    ],
  });
  assert.equal(stepped.some((row) => row.kind === "skip_low"), false);
});

test("status that reverses twice in 48 hours is flip-flopping, and one correction is not", () => {
  const t0 = Date.parse("2026-11-02T15:00:00Z");
  const noisy = detectAnomalies({
    locationId: "avondale",
    now: t0 + DAY,
    observedSince: t0,
    latestReviewAt: t0,
    items: [{ itemId: "huevo", status: "low", touchedAt: t0 }],
    barcodeOwners: new Map(),
    events: [
      event({ itemId: "huevo", at: t0, statusAfter: "sufficient" }),
      event({ itemId: "huevo", at: t0 + 60 * 60 * 1000, statusBefore: "sufficient", statusAfter: "low" }),
      event({ itemId: "huevo", at: t0 + 2 * 60 * 60 * 1000, statusBefore: "low", statusAfter: "sufficient" }),
      event({ itemId: "huevo", at: t0 + 3 * 60 * 60 * 1000, statusBefore: "sufficient", statusAfter: "low" }),
    ],
  });
  assert.equal(noisy.some((row) => row.kind === "flip_flop" && row.locationId === "avondale"), true);

  const once = detectAnomalies({
    locationId: "avondale",
    now: t0 + DAY,
    observedSince: t0,
    latestReviewAt: t0,
    items: [{ itemId: "huevo", status: "sufficient", touchedAt: t0 }],
    barcodeOwners: new Map(),
    events: [
      event({ itemId: "huevo", at: t0, statusAfter: "low" }),
      event({ itemId: "huevo", at: t0 + 60 * 60 * 1000, statusBefore: "low", statusAfter: "sufficient" }),
    ],
  });
  assert.equal(once.some((row) => row.kind === "flip_flop"), false);
});

test("out within a day of a receipt is flagged, and out two days later is not", () => {
  const t0 = Date.parse("2026-11-03T15:00:00Z");
  const soon = detectAnomalies({
    locationId: "glendale",
    now: t0 + 3 * 60 * 60 * 1000,
    observedSince: t0,
    latestReviewAt: t0,
    items: [{ itemId: "crema", status: "out", touchedAt: t0 + 2 * 60 * 60 * 1000 }],
    barcodeOwners: new Map(),
    events: [
      event({ itemId: "crema", at: t0, statusBefore: "low", statusAfter: "sufficient", purchase: "received" }),
      event({ itemId: "crema", at: t0 + 2 * 60 * 60 * 1000, statusBefore: "sufficient", statusAfter: "out" }),
    ],
  });
  assert.equal(soon.some((row) => row.kind === "out_after_receipt"), true);

  const later = detectAnomalies({
    locationId: "glendale",
    now: t0 + 3 * DAY,
    observedSince: t0,
    latestReviewAt: t0,
    items: [{ itemId: "crema", status: "out", touchedAt: t0 + 2 * DAY }],
    barcodeOwners: new Map(),
    events: [
      event({ itemId: "crema", at: t0, statusBefore: "low", statusAfter: "sufficient", action: "purchased" }),
      event({ itemId: "crema", at: t0 + 2 * DAY, statusBefore: "sufficient", statusAfter: "out" }),
    ],
  });
  assert.equal(later.some((row) => row.kind === "out_after_receipt"), false);

  const same = detectAnomalies({
    locationId: "glendale",
    now: t0,
    observedSince: t0 - DAY,
    latestReviewAt: t0,
    items: [{ itemId: "crema", status: "out", touchedAt: t0 }],
    barcodeOwners: new Map(),
    events: [
      event({
        itemId: "crema",
        at: t0,
        statusBefore: "sufficient",
        statusAfter: "out",
        purchase: "shipped",
      }),
    ],
  });
  assert.equal(same.some((row) => row.kind === "out_after_receipt"), true);
});

test("a location with no review for 2 days is flagged, and a fresh review is not", () => {
  const now = Date.parse("2026-12-05T18:00:00Z");
  const stale = detectAnomalies({
    locationId: "glendale",
    now,
    observedSince: now - 5 * DAY,
    latestReviewAt: now - 3 * DAY,
    items: [{ itemId: "totopos", status: "unreviewed", touchedAt: now - 3 * DAY }],
    events: [],
    barcodeOwners: new Map(),
  });
  assert.equal(stale.filter((row) => row.kind === "location_stale").length, 1);
  assert.equal(stale.some((row) => row.kind === "stale_unreviewed"), false);

  const fresh = detectAnomalies({
    locationId: "avondale",
    now,
    observedSince: now - 5 * DAY,
    latestReviewAt: now - 60 * 60 * 1000,
    items: [
      { itemId: "totopos", status: "sufficient", touchedAt: now - 60 * 60 * 1000 },
      { itemId: "crema", status: "unreviewed", touchedAt: now - 3 * DAY },
    ],
    events: [],
    barcodeOwners: new Map(),
  });
  assert.equal(fresh.some((row) => row.kind === "location_stale"), false);
  assert.deepEqual(
    fresh.filter((row) => row.kind === "stale_unreviewed").map((row) => row.itemId),
    ["crema"],
  );

  const brandNew = detectAnomalies({
    locationId: "avondale",
    now,
    observedSince: now - 60 * 60 * 1000,
    latestReviewAt: null,
    items: [{ itemId: "crema", status: "unreviewed", touchedAt: null }],
    events: [],
    barcodeOwners: new Map(),
  });
  assert.equal(brandNew.some((row) => row.kind === "location_stale"), false);
  assert.equal(brandNew.some((row) => row.kind === "stale_unreviewed"), false);
});

test("a barcode established on one product flags a later scan on another, and a new code does not", () => {
  const owners = barcodeOwnersFromCounts([
    { barcode: "111", itemId: "huevo", count: 2 },
    { barcode: "111", itemId: "totopos", count: 1 },
    { barcode: "222", itemId: "crema", count: 1 },
  ]);
  assert.equal(owners.get("111"), "huevo");
  assert.equal(owners.has("222"), false);

  const t0 = Date.parse("2026-12-01T15:00:00Z");
  const rows = detectAnomalies({
    locationId: "glendale",
    now: t0,
    observedSince: t0 - DAY,
    latestReviewAt: t0,
    items: [],
    barcodeOwners: owners,
    events: [
      event({ itemId: "totopos", at: t0, statusBefore: "sufficient", statusAfter: "low", barcode: "111" }),
      event({ itemId: "huevo", at: t0 - 1000, statusAfter: "sufficient", barcode: "111" }),
      event({ itemId: "crema", at: t0, statusAfter: "low", barcode: "999" }),
    ],
  });
  const mismatches = rows.filter((row) => row.kind === "barcode_mismatch");
  assert.equal(mismatches.length, 1);
  assert.equal(mismatches[0].itemId, "totopos");
  assert.equal(mismatches[0].otherItemId, "huevo");
  assert.equal(mismatches[0].barcode, "111");
  assert.equal(mismatches[0].locationId, "glendale");
});

test("a tie or a single scan does not crown a barcode owner", () => {
  const owners = barcodeOwnersFromCounts([
    { barcode: "111", itemId: "huevo", count: 2 },
    { barcode: "111", itemId: "totopos", count: 2 },
    { barcode: "333", itemId: "crema", count: 1 },
  ]);
  assert.equal(owners.has("111"), false);
  assert.equal(owners.has("333"), false);
});
