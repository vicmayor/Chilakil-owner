import test from "node:test";
import assert from "node:assert/strict";
import { buildHomeSales, buildWeekSales, change, dayFigures, featuredDate, laborShare } from "./owner-views";
import type { SalesRecord } from "./sales-view";

function row(partial: Pick<SalesRecord, "locationId" | "date" | "netSales"> & Partial<SalesRecord>): SalesRecord {
  return {
    grossSales: partial.netSales * 1.1,
    discounts: 0,
    refunds: 0,
    tips: 0,
    tax: null,
    orderCount: 10,
    averageTicket: partial.netSales / 10,
    inStoreGross: null,
    inStoreOrders: null,
    doorDashGross: null,
    doorDashOrders: null,
    uberEatsGross: null,
    uberEatsOrders: null,
    grubhubGross: null,
    grubhubOrders: null,
    newCustomers: null,
    returningCustomers: null,
    identifiedCustomers: null,
    source: "square",
    importedAt: "2026-11-30T14:00:00.000Z",
    ...partial,
  };
}

test("featuredDate is today when imported, else the latest day not after today", () => {
  const records = [
    row({ locationId: "glendale", date: "2026-11-29", netSales: 100 }),
    row({ locationId: "glendale", date: "2026-11-30", netSales: 100 }),
    row({ locationId: "avondale", date: "2026-12-03", netSales: 100 }),
  ];
  assert.equal(featuredDate(records, ["glendale"], "2026-12-01"), "2026-11-30");
  assert.equal(featuredDate(records, ["glendale"], "2026-11-30"), "2026-11-30");
  assert.equal(featuredDate(records, ["avondale"], "2026-12-01"), null);
});

test("a single location never includes the other store", () => {
  const records = [
    row({ locationId: "glendale", date: "2026-11-30", netSales: 4510 }),
    row({ locationId: "avondale", date: "2026-11-30", netSales: 1722 }),
  ];
  const gl = dayFigures(records, ["glendale"], "2026-11-30");
  assert.equal(gl?.net, 4510);
  assert.deepEqual(gl?.byLocation, [{ locationId: "glendale", net: 4510 }]);
  const all = dayFigures(records, ["glendale", "avondale"], "2026-11-30");
  assert.equal(all?.net, 6232);
  assert.equal(all?.complete, true);
  assert.deepEqual(all?.byLocation, [
    { locationId: "glendale", net: 4510 },
    { locationId: "avondale", net: 1722 },
  ]);
});

test("combined customer counts need every store to report", () => {
  const records = [
    row({ locationId: "glendale", date: "2026-11-30", netSales: 1, newCustomers: 18, returningCustomers: 41 }),
    row({ locationId: "avondale", date: "2026-11-30", netSales: 1, newCustomers: null, returningCustomers: 22 }),
  ];
  const all = dayFigures(records, ["glendale", "avondale"], "2026-11-30");
  assert.equal(all?.newCustomers, null);
  assert.equal(all?.returningCustomers, 63);
});

test("channels: share of channel gross, unknown channels hidden", () => {
  const records = [
    row({
      locationId: "glendale",
      date: "2026-11-30",
      netSales: 900,
      inStoreGross: 750,
      inStoreOrders: 20,
      doorDashGross: 250,
      doorDashOrders: 6,
    }),
  ];
  const day = dayFigures(records, ["glendale"], "2026-11-30");
  assert.deepEqual(
    day?.channels.map((line) => [line.channel, line.gross, line.orders, line.share]),
    [
      ["in_store", 750, 20, 0.75],
      ["doordash", 250, 6, 0.25],
    ],
  );
});

test("home compares against the same weekday last week and builds 7 bars", () => {
  const records = [
    row({ locationId: "glendale", date: "2026-11-30", netSales: 4510 }),
    row({ locationId: "glendale", date: "2026-11-23", netSales: 4168 }),
    row({ locationId: "glendale", date: "2026-11-28", netSales: 5000 }),
  ];
  const home = buildHomeSales(records, ["glendale"], "2026-12-01");
  assert.equal(home.date, "2026-11-30");
  assert.equal(home.isToday, false);
  assert.ok(home.change != null && Math.abs(home.change - (4510 / 4168 - 1)) < 1e-9);
  assert.equal(home.last7.length, 7);
  assert.equal(home.last7[6].date, "2026-11-30");
  assert.equal(home.last7[0].date, "2026-11-24");
  assert.equal(home.last7[4].net, 5000);
  assert.equal(home.last7[5].net, null);
  assert.equal(home.last7Total, 9510);
});

test("home with no sales is empty, not zero", () => {
  const home = buildHomeSales([], ["avondale"], "2026-12-01");
  assert.equal(home.date, null);
  assert.equal(home.day, null);
});

test("week runs Sunday–Saturday and compares the same weekdays", () => {
  const records = [
    // week of Sun Nov 29: only Sun and Mon so far
    row({ locationId: "glendale", date: "2026-11-29", netSales: 1000, orderCount: 20 }),
    row({ locationId: "glendale", date: "2026-11-30", netSales: 3000, orderCount: 60 }),
    // previous week
    row({ locationId: "glendale", date: "2026-11-22", netSales: 1000 }),
    row({ locationId: "glendale", date: "2026-11-23", netSales: 1000 }),
    row({ locationId: "glendale", date: "2026-11-28", netSales: 9999 }),
  ];
  const week = buildWeekSales(records, ["glendale"], "2026-11-30");
  assert.equal(week.start, "2026-11-29");
  assert.equal(week.end, "2026-12-05");
  assert.equal(week.net, 4000);
  assert.equal(week.orders, 80);
  assert.equal(week.averageTicket, 50);
  assert.equal(week.previousNet, 2000);
  assert.equal(week.change, 1);
  assert.equal(week.bestDate, "2026-11-30");
  assert.deepEqual(
    week.bars.map((bar) => bar.net),
    [1000, 3000, null, null, null, null, null],
  );
  assert.deepEqual(
    week.days.map((d) => [d.date, d.change]),
    [
      ["2026-11-30", 2],
      ["2026-11-29", 0],
    ],
  );
});

test("change and labor share guard against zero", () => {
  assert.equal(change(10, 0), null);
  assert.equal(laborShare(0, 1000), null);
  assert.equal(laborShare(300, 0), null);
  assert.equal(laborShare(300, 1000), 0.3);
});
