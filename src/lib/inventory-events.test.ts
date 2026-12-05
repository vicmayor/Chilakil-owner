import test from "node:test";
import assert from "node:assert/strict";
import { diffSnapshots, parseInventoryEvents, teamEventDedupeKey } from "./inventory-events";

test("inventory events accept the Team shape and skip a bad row", () => {
  const parsed = parseInventoryEvents({
    events: [
      {
        product: "totopos",
        location: "glendale",
        action: "status_change",
        statusBefore: "sufficient",
        statusAfter: "low",
        at: 1_764_000_000_000,
        actorLabel: "Ana",
        hasPhoto: true,
        barcode: "012345678905",
      },
      {
        product: "huevo",
        location: "avondale",
        action: "received",
        statusBefore: "low",
        statusAfter: "sufficient",
        at: "1764000001000",
        actorLabel: null,
        hasPhoto: false,
        barcode: null,
      },
      { product: "", location: "glendale", at: 1 },
      { product: "crema", location: "phoenix", at: 1_764_000_000_000 },
    ],
  });
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.events.length, 2);
  assert.equal(parsed.events[0].locationId, "glendale");
  assert.equal(parsed.events[0].itemId, "totopos");
  assert.equal(parsed.events[0].statusBefore, "sufficient");
  assert.equal(parsed.events[0].statusAfter, "low");
  assert.equal(parsed.events[0].hasPhoto, true);
  assert.equal(parsed.events[0].barcode, "012345678905");
  assert.equal(parsed.events[0].actorLabel, "Ana");
  assert.equal(parsed.events[1].locationId, "avondale");
  assert.equal(parsed.events[1].at, 1_764_000_001_000);
  assert.ok(teamEventDedupeKey(parsed.events[0]).startsWith("team|glendale|totopos|"));
});

test("a payload without an events array is not a successful read", () => {
  const parsed = parseInventoryEvents({ generatedAt: "2026-12-05T12:00:00Z" });
  assert.equal(parsed.ok, false);
});

test("a snapshot diff records a status change once and ignores an unchanged resync", () => {
  const syncedAtMs = Date.parse("2026-12-05T18:00:00Z");
  const previous = [
    {
      itemId: "totopos",
      status: "sufficient",
      purchase: null,
      delivery: null,
      lastUpdatedAt: "2026-12-01T15:00:00-07:00",
    },
    {
      itemId: "huevo",
      status: "low",
      purchase: "needed",
      delivery: null,
      lastUpdatedAt: "2026-12-04T15:00:00-07:00",
    },
  ];
  const next = [
    {
      itemId: "totopos",
      status: "low",
      purchase: "needed",
      delivery: null,
      lastUpdatedAt: "2026-12-05T09:00:00-07:00",
    },
    {
      itemId: "huevo",
      status: "low",
      purchase: "needed",
      delivery: null,
      lastUpdatedAt: "2026-12-04T15:00:00-07:00",
    },
  ];
  const changed = diffSnapshots({ locationId: "glendale", syncedAtMs, previous, next });
  assert.equal(changed.length, 1);
  assert.equal(changed[0].itemId, "totopos");
  assert.equal(changed[0].statusBefore, "sufficient");
  assert.equal(changed[0].statusAfter, "low");
  assert.equal(changed[0].purchase, "needed");
  assert.equal(changed[0].at, Date.parse("2026-12-05T09:00:00-07:00"));

  const again = diffSnapshots({ locationId: "glendale", syncedAtMs: syncedAtMs + 60_000, previous: next, next });
  assert.equal(again.length, 0);
});

test("the first snapshot uses lastUpdatedAt as the baseline and Avondale stays separate", () => {
  const first = diffSnapshots({
    locationId: "avondale",
    syncedAtMs: Date.parse("2026-12-05T18:00:00Z"),
    previous: [],
    next: [
      {
        itemId: "crema",
        status: "unreviewed",
        purchase: null,
        delivery: null,
        lastUpdatedAt: null,
      },
    ],
  });
  assert.equal(first.length, 1);
  assert.equal(first[0].locationId, "avondale");
  assert.equal(first[0].statusBefore, null);
  assert.equal(first[0].statusAfter, "unreviewed");
  assert.equal(first[0].barcode, null);
  assert.equal(first[0].at, Date.parse("2026-12-05T18:00:00Z"));
});
