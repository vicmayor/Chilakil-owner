import test from "node:test";
import assert from "node:assert/strict";
import {
  adBookLines,
  campaignsForScope,
  campaignTotals,
  costPerResult,
  cpc,
  ctr,
  changeRatio,
  dailySeries,
  locationBreakdown,
  parseAdPeriod,
  platformBreakdown,
  platformInText,
  previousPeriod,
  totalsFor,
  type AdCampaignData,
  type AdDay,
} from "./ads";
import { planPostings } from "./accounting";

function day(date: string, spend: number, extra: Partial<AdDay> = {}): AdDay {
  return { date, spend, impressions: 1000, reach: 400, clicks: 20, messages: 2, calls: 0, directions: 1, purchases: 0, ...extra };
}

const RANGE = { start: "2026-11-01", end: "2026-11-30" };

const CAMPAIGNS: AdCampaignData[] = [
  { id: "g1", platform: "meta", name: "Glendale", status: "active", objective: "messages", locationId: "glendale", isExample: false, days: [day("2026-11-02", 30), day("2026-11-03", 20)] },
  { id: "a1", platform: "meta", name: "Avondale", status: "active", objective: "messages", locationId: "avondale", isExample: false, days: [day("2026-11-02", 15)] },
  { id: "n1", platform: "meta", name: "Catering", status: "paused", objective: "calls", locationId: null, isExample: false, days: [day("2026-11-05", 8)] },
  { id: "x1", platform: "google", name: "Search", status: "active", objective: "calls", locationId: "glendale", isExample: true, days: [day("2026-11-02", 50)] },
];

test("one location shows only its own tagged campaigns", () => {
  assert.deepEqual(campaignsForScope(CAMPAIGNS, "glendale").map((c) => c.id), ["g1", "x1"]);
  assert.deepEqual(campaignsForScope(CAMPAIGNS, "avondale").map((c) => c.id), ["a1"]);
  const glendale = totalsFor(campaignsForScope(CAMPAIGNS, "glendale"), RANGE);
  assert.equal(glendale.spend, 100);
  const avondale = totalsFor(campaignsForScope(CAMPAIGNS, "avondale"), RANGE);
  assert.equal(avondale.spend, 15);
});

test("Sin local counts only in Todos, and Todos equals the sum of its parts", () => {
  assert.ok(!campaignsForScope(CAMPAIGNS, "glendale").some((c) => c.locationId === null));
  assert.ok(!campaignsForScope(CAMPAIGNS, "avondale").some((c) => c.locationId === null));
  const all = totalsFor(campaignsForScope(CAMPAIGNS, "all"), RANGE);
  assert.equal(all.spend, 123);
  const parts = locationBreakdown(CAMPAIGNS, RANGE);
  assert.deepEqual(parts.map((p) => [p.locationId, p.totals.spend]), [["glendale", 100], ["avondale", 15], [null, 8]]);
  assert.equal(parts.reduce((sum, p) => sum + p.totals.spend, 0), all.spend);
});

test("CTR, cost per click and cost per result", () => {
  const t = campaignTotals(CAMPAIGNS[0], RANGE);
  assert.equal(t.impressions, 2000);
  assert.equal(t.clicks, 40);
  assert.equal(t.results, 6);
  assert.equal(ctr(t), 0.02);
  assert.equal(cpc(t), 1.25);
  assert.equal(costPerResult(t), 50 / 6);
  assert.equal(ctr({ clicks: 3, impressions: 0 }), null);
  assert.equal(cpc({ spend: 10, clicks: 0 }), null);
  assert.equal(costPerResult({ spend: 10, results: 0 }), null);
});

test("ratios come from totals, not from averaging campaign ratios", () => {
  const a: AdCampaignData = { ...CAMPAIGNS[0], id: "r1", days: [day("2026-11-02", 10, { clicks: 1, impressions: 100 })] };
  const b: AdCampaignData = { ...CAMPAIGNS[0], id: "r2", days: [day("2026-11-02", 90, { clicks: 9, impressions: 900 })] };
  const sum = totalsFor([a, b], RANGE);
  assert.equal(cpc(sum), 10);
  assert.equal(ctr(sum), 0.01);
});

test("days outside the period do not count", () => {
  const t = campaignTotals(CAMPAIGNS[0], { start: "2026-11-03", end: "2026-11-03" });
  assert.equal(t.spend, 20);
});

test("change against the previous period", () => {
  assert.equal(changeRatio(110, 100), 0.1);
  assert.equal(changeRatio(5, 0), null);
  assert.equal(changeRatio(null, 3), null);
});

test("platform comparison marks example platforms", () => {
  const parts = platformBreakdown(CAMPAIGNS, RANGE);
  assert.deepEqual(parts.map((p) => [p.platform, p.isExample, p.totals.spend]), [["meta", false, 73], ["google", true, 50]]);
});

test("daily series has one point per day, zeros included", () => {
  const series = dailySeries(CAMPAIGNS, { start: "2026-11-01", end: "2026-11-03" });
  assert.deepEqual(series.map((p) => p.spend), [0, 95, 20]);
  assert.deepEqual(series.map((p) => p.results), [0, 9, 3]);
});

test("periods end yesterday and compare with the same length before", () => {
  const today = "2026-12-05";
  assert.deepEqual(parseAdPeriod("7", undefined, undefined, today), { kind: "7", start: "2026-11-28", end: "2026-12-04" });
  assert.deepEqual(parseAdPeriod(undefined, undefined, undefined, today), { kind: "30", start: "2026-11-05", end: "2026-12-04" });
  assert.deepEqual(parseAdPeriod("month", undefined, undefined, "2026-12-01"), { kind: "month", start: "2026-11-01", end: "2026-11-30" });
  assert.deepEqual(previousPeriod(parseAdPeriod("month", undefined, undefined, today)), { start: "2026-11-01", end: "2026-11-30" });
  assert.deepEqual(previousPeriod(parseAdPeriod("7", undefined, undefined, today)), { start: "2026-11-21", end: "2026-11-27" });
  assert.deepEqual(parseAdPeriod("custom", "2026-11-01", "2026-11-15", today), { kind: "custom", start: "2026-11-01", end: "2026-11-15" });
  assert.equal(parseAdPeriod("custom", "2026-11-15", "2026-11-01", today).kind, "30");
  assert.equal(parseAdPeriod("custom", "2026-11-01", "2027-01-01", today).end, "2026-12-04");
});

test("ad spend posts to Marketing 6500 of its own location only", () => {
  const { lines, skipped } = adBookLines(CAMPAIGNS, []);
  assert.deepEqual(skipped, []);
  assert.ok(lines.every((line) => line.accountCode === "6500" && line.source === "ads"));
  assert.deepEqual(
    lines.map((line) => [line.locationId, line.date, line.amount]),
    [["avondale", "2026-11-02", 15], ["glendale", "2026-11-02", 30], ["glendale", "2026-11-03", 20]],
  );
  // Sin local and example data never reach the books.
  assert.ok(!lines.some((line) => line.amount === 8 || line.amount === 50));
});

test("a hand-entered Marketing expense that names the platform is not counted twice", () => {
  const manual = [{ locationId: "glendale", date: "2026-11-20", vendor: "Facebook Ads", memo: null }];
  const { lines, skipped } = adBookLines(CAMPAIGNS, manual);
  const glendale = lines.filter((line) => line.locationId === "glendale");
  assert.ok(glendale.every((line) => line.amount === 0));
  assert.equal(lines.find((line) => line.locationId === "avondale")?.amount, 15);
  assert.deepEqual(skipped, [{ platform: "meta", locationId: "glendale", month: "2026-11", amount: 50 }]);
});

test("a manual expense for another month, location or platform does not block ad spend", () => {
  const manual = [
    { locationId: "glendale", date: "2026-10-31", vendor: "Meta", memo: null },
    { locationId: "avondale", date: "2026-11-02", vendor: "Google", memo: null },
    { locationId: "glendale", date: "2026-11-02", vendor: "Imprenta", memo: "volantes" },
  ];
  const { lines, skipped } = adBookLines(CAMPAIGNS, manual);
  assert.equal(skipped.length, 0);
  assert.equal(lines.reduce((sum, line) => sum + line.amount, 0), 65);
});

test("ad lines reverse when a manual expense arrives later, and repost nothing twice", () => {
  const first = adBookLines(CAMPAIGNS, []).lines;
  const posted = planPostings([], first).map((line) => ({ sourceKey: line.sourceKey, amount: line.amount }));
  assert.equal(planPostings(posted, first).length, 0);
  const later = adBookLines(CAMPAIGNS, [{ locationId: "glendale", date: "2026-11-01", vendor: "Instagram", memo: null }]).lines;
  const plan = planPostings(posted, later);
  assert.deepEqual(plan.map((line) => [line.locationId, line.amount, line.source]), [["glendale", -30, "adjustment"], ["glendale", -20, "adjustment"]]);
});

test("platform names in hand-entered vendors", () => {
  assert.equal(platformInText("Meta Platforms"), "meta");
  assert.equal(platformInText("IG boost"), "meta");
  assert.equal(platformInText("Google Ads"), "google");
  assert.equal(platformInText("TikTok"), "tiktok");
  assert.equal(platformInText("Tik Tok"), "tiktok");
  assert.equal(platformInText("Metal shop"), null);
  assert.equal(platformInText(null), null);
});
