import test from "node:test";
import assert from "node:assert/strict";
import { buildPnl, monthRange, planPostings, type BookLine, type PnlEntry } from "./accounting";
import { selectLaborLines, type CashWagePosting, type EstimatedLaborDay } from "./cash-wages";
import { cashWageReport } from "./tax-pack";

function asEntries(lines: BookLine[]): PnlEntry[] {
  return lines.map((line) => ({
    locationId: line.locationId,
    date: line.date,
    accountCode: line.accountCode,
    kind: "expense" as const,
    name: "Labor",
    amount: line.amount,
  }));
}

const days: EstimatedLaborDay[] = [
  { locationId: "glendale", employeeId: "ana", periodStart: "2026-12-06", shiftId: "s1", date: "2026-12-06", hours: 10, hourlyRate: 16 },
  { locationId: "avondale", employeeId: "ana", periodStart: "2026-12-06", shiftId: "s2", date: "2026-12-06", hours: 4, hourlyRate: 15 },
  { locationId: "glendale", employeeId: "luis", periodStart: "2026-12-06", shiftId: "s3", date: "2026-12-07", hours: 8, hourlyRate: 14 },
];

const anaCash: CashWagePosting = {
  id: "p1",
  locationId: "glendale",
  workerId: "w-ana",
  workerName: "Ana",
  teamEmployeeId: "ana",
  periodStart: "2026-12-06",
  date: "2026-12-12",
  amount: 100,
  note: "",
};

test("a cash payment replaces that worker's estimate at that location only", () => {
  const lines = selectLaborLines(days, [anaCash]);
  const glendale = buildPnl(asEntries(lines), "glendale", monthRange(2026, 12));
  const avondale = buildPnl(asEntries(lines), "avondale", monthRange(2026, 12));
  assert.equal(glendale.expenseTotal, 212);
  assert.equal(avondale.expenseTotal, 60);
  assert.equal(lines.filter((line) => line.source === "labor" && line.locationId === "glendale").length, 1);
  assert.equal(lines.find((line) => line.source === "cash")?.amount, 100);
  assert.equal(lines.find((line) => line.source === "cash")?.accountCode, "5200");
  assert.equal(lines.some((line) => line.locationId === "glendale" && line.source === "labor" && line.amount === 160), false);

  const posted = planPostings([], lines);
  assert.equal(posted.length, lines.length);
  assert.equal(posted.every((line) => line.source !== "adjustment"), true);
  const again = planPostings(
    lines.map((line) => ({ sourceKey: line.sourceKey, amount: line.amount })),
    lines,
  );
  assert.equal(again.length, 0);
});

test("a reversing cash payment brings the hours estimate back and does not delete the first payment", () => {
  const lines = selectLaborLines(days, [anaCash, { ...anaCash, id: "p2", amount: -100 }]);
  const glendale = buildPnl(asEntries(lines), "glendale", monthRange(2026, 12));
  assert.equal(glendale.expenseTotal, 272);
  assert.equal(lines.filter((line) => line.sourceKey.startsWith("cashwage:")).length, 2);
  assert.notEqual(lines.find((line) => line.sourceKey === "cashwage:p1")?.sourceKey, lines.find((line) => line.sourceKey === "cashwage:p2")?.sourceKey);
});

test("a hand-added worker's cash does not replace someone else's hours", () => {
  const lines = selectLaborLines(days, [{ ...anaCash, id: "hand", teamEmployeeId: null, workerName: "Rosa", amount: 40 }]);
  const glendale = buildPnl(asEntries(lines), "glendale", monthRange(2026, 12));
  assert.equal(glendale.expenseTotal, 160 + 112 + 40);
  assert.equal(buildPnl(asEntries(lines), "avondale", monthRange(2026, 12)).expenseTotal, 60);
});

test("cash wage totals stay on the location and flag every person for the accountant", () => {
  const rows = [
    { workerId: "ana", workerName: "Ana", locationId: "glendale", date: "2026-02-10", amount: 100 },
    { workerId: "ana", workerName: "Ana", locationId: "glendale", date: "2026-05-02", amount: 50 },
    { workerId: "ana", workerName: "Ana", locationId: "avondale", date: "2026-05-02", amount: 80 },
    { workerId: "luis", workerName: "Luis", locationId: "avondale", date: "2026-11-01", amount: 40 },
    { workerId: "ana", workerName: "Ana", locationId: "glendale", date: "2025-12-31", amount: 999 },
  ];
  const glendale = cashWageReport(rows, "glendale", 2026);
  assert.equal(glendale.combined, false);
  assert.equal(glendale.workers.length, 1);
  assert.equal(glendale.workers[0].quarters[0].amount, 100);
  assert.equal(glendale.workers[0].quarters[1].amount, 50);
  assert.equal(glendale.workers[0].yearTotal, 150);
  assert.equal(glendale.workers[0].reportFlag, true);
  assert.equal(glendale.yearTotal, 150);

  const both = cashWageReport(rows, "all", 2026);
  assert.equal(both.combined, true);
  assert.equal(both.workers.find((person) => person.workerId === "ana")?.yearTotal, 230);
  assert.equal(both.workers.find((person) => person.workerId === "luis")?.quarters[3].amount, 40);
  assert.equal(both.yearTotal, 270);
  assert.equal(both.workers.every((person) => person.reportFlag), true);
});
