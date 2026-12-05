import test from "node:test";
import assert from "node:assert/strict";
import { buildTeamNow, hoursMinutes, hoursShort, showLivePulse } from "./team-now";
import type { EmployeeHoursLine, EmployeeHoursView } from "./employee-hours";

function employee(partial: Partial<EmployeeHoursLine> & Pick<EmployeeHoursLine, "employeeId" | "employeeName" | "hours">): EmployeeHoursLine {
  return {
    hourlyRate: 17,
    grossPayEstimate: partial.hours * 17,
    cashPaid: null,
    appliedHourlyRates: [17],
    segments: [],
    openShifts: [],
    dateHours: [],
    ...partial,
  };
}

// 1:20 pm Phoenix on Wed Dec 2 2026
const NOW = new Date("2026-12-02T13:20:00-07:00");

const view: EmployeeHoursView = {
  latestSyncedAt: null,
  lastError: null,
  periods: [
    {
      periodStart: "2026-11-29",
      periodEnd: "2026-12-05",
      status: "pending",
      statusCoversBothLocations: true,
      locations: [
        {
          locationId: "glendale",
          hours: 67.5,
          grossPayEstimate: 1147.5,
          laborCost: 1147.5,
          squareSales: 0,
          salesDaysOnFile: 0,
          periodDays: 7,
          laborPct: null,
          employees: [
            employee({
              employeeId: "rosa",
              employeeName: "Rosa M.",
              hours: 41.5,
              openShifts: [{ shiftId: "r1", clockIn: "2026-12-02T06:02:00-07:00" }],
              dateHours: [{ date: "2026-12-02", hours: 1 }],
            }),
            employee({
              employeeId: "andres",
              employeeName: "Andrés G.",
              hours: 26,
              openShifts: [{ shiftId: "a1", clockIn: "2026-12-01T15:58:00-07:00" }],
            }),
          ],
        },
        {
          locationId: "avondale",
          hours: 29.5,
          grossPayEstimate: 501.5,
          laborCost: 501.5,
          squareSales: 0,
          salesDaysOnFile: 0,
          periodDays: 7,
          laborPct: null,
          employees: [
            employee({
              employeeId: "marco",
              employeeName: "Marco V.",
              hours: 29.5,
              openShifts: [{ shiftId: "m1", clockIn: "2026-12-02T10:00:00-07:00" }],
            }),
          ],
        },
      ],
    },
  ],
};

test("open shifts from today are on shift; older ones are missing a clock-out", () => {
  const now = buildTeamNow(view, NOW);
  assert.deepEqual(
    now.onShift.map((p) => [p.employeeId, p.locationId, p.minutes]),
    [
      ["rosa", "glendale", 438],
      ["marco", "avondale", 200],
    ],
  );
  assert.deepEqual(now.missing.map((p) => p.employeeId), ["andres"]);
  assert.equal(now.minutesToday, 60 + 438 + 200);
});

test("people are sorted by hours and totals come from Team", () => {
  const now = buildTeamNow(view, NOW);
  assert.deepEqual(now.people.map((p) => p.employeeId), ["rosa", "marco", "andres"]);
  assert.equal(now.weekHours, 97);
  assert.equal(now.pay, 1649);
  assert.equal(now.status, "pending");
});

test("no periods means an empty summary", () => {
  const now = buildTeamNow({ periods: [], latestSyncedAt: null, lastError: null }, NOW);
  assert.equal(now.periodStart, null);
  assert.equal(now.onShift.length, 0);
});

test("the live pulse is on only while someone is clocked in", () => {
  const now = buildTeamNow(view, NOW);
  assert.equal(showLivePulse(now.onShift.length), true);
  assert.equal(showLivePulse(1), true);
  const empty = buildTeamNow({ periods: [], latestSyncedAt: null, lastError: null }, NOW);
  assert.equal(empty.onShift.length, 0);
  assert.equal(showLivePulse(empty.onShift.length), false);
  assert.equal(showLivePulse(0), false);
});

test("hour formatting", () => {
  assert.equal(hoursMinutes(443), "7 h 23");
  assert.equal(hoursMinutes(5), "0 h 05");
  assert.equal(hoursShort(41.5), "41.5 h");
  assert.equal(hoursShort(34), "34 h");
});
