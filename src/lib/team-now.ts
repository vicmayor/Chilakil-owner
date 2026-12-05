import { phoenixToday } from "@/lib/dates";
import type { EmployeeHoursView } from "@/lib/employee-hours";
import type { LocationId } from "@/lib/location";

/**
 * Pure summary for the Equipo screen, read-only from what Team sent.
 * Open shifts that started today are "on shift now". Open shifts from an
 * earlier day are missing a clock-out and need a fix in Chilakil Team.
 */

export type OnShift = {
  employeeId: string;
  name: string;
  locationId: LocationId;
  clockIn: string;
  minutes: number;
};

export type MissingClockOut = {
  employeeId: string;
  name: string;
  locationId: LocationId;
  clockIn: string;
};

export type PersonHours = {
  employeeId: string;
  name: string;
  locationId: LocationId;
  hours: number;
};

export type TeamNow = {
  periodStart: string | null;
  periodEnd: string | null;
  status: "pending" | "approved" | null;
  onShift: OnShift[];
  missing: MissingClockOut[];
  people: PersonHours[];
  weekHours: number;
  pay: number;
  /** Closed segments dated today plus time on the clock for open shifts. */
  minutesToday: number;
};

export function buildTeamNow(view: EmployeeHoursView, now = new Date()): TeamNow {
  const today = phoenixToday(now);
  const period = view.periods[0];
  if (!period) {
    return {
      periodStart: null,
      periodEnd: null,
      status: null,
      onShift: [],
      missing: [],
      people: [],
      weekHours: 0,
      pay: 0,
      minutesToday: 0,
    };
  }

  const onShift: OnShift[] = [];
  const missing: MissingClockOut[] = [];
  const people: PersonHours[] = [];
  let closedTodayHours = 0;

  for (const block of period.locations) {
    for (const employee of block.employees) {
      people.push({
        employeeId: employee.employeeId,
        name: employee.employeeName,
        locationId: block.locationId,
        hours: employee.hours,
      });
      for (const day of employee.dateHours) {
        if (day.date === today) closedTodayHours += day.hours;
      }
      for (const shift of employee.openShifts) {
        const started = new Date(shift.clockIn);
        if (Number.isNaN(started.getTime())) continue;
        if (phoenixToday(started) === today) {
          onShift.push({
            employeeId: employee.employeeId,
            name: employee.employeeName,
            locationId: block.locationId,
            clockIn: shift.clockIn,
            minutes: Math.max(0, Math.floor((now.getTime() - started.getTime()) / 60_000)),
          });
        } else {
          missing.push({
            employeeId: employee.employeeId,
            name: employee.employeeName,
            locationId: block.locationId,
            clockIn: shift.clockIn,
          });
        }
      }
    }
  }

  onShift.sort((a, b) => a.clockIn.localeCompare(b.clockIn));
  missing.sort((a, b) => b.clockIn.localeCompare(a.clockIn));
  people.sort((a, b) => b.hours - a.hours || a.name.localeCompare(b.name, "es"));

  return {
    periodStart: period.periodStart,
    periodEnd: period.periodEnd,
    status: period.status,
    onShift,
    missing,
    people,
    weekHours: round2(period.locations.reduce((sum, block) => sum + block.hours, 0)),
    pay: round2(period.locations.reduce((sum, block) => sum + block.grossPayEstimate, 0)),
    minutesToday: Math.round(closedTodayHours * 60) + onShift.reduce((sum, person) => sum + person.minutes, 0),
  };
}

/** "7 h 23" — hours and zero-padded minutes. */
export function hoursMinutes(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  return `${Math.floor(safe / 60)} h ${String(safe % 60).padStart(2, "0")}`;
}

/** "41.5 h" — one decimal, no trailing .0. */
export function hoursShort(hours: number): string {
  const rounded = Math.round(hours * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)} h`;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** The green live pulse is only for someone actually clocked in. */
export function showLivePulse(onShiftCount: number): boolean {
  return onShiftCount > 0;
}
