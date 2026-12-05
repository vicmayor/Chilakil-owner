import { phoenixSunday, shiftIsoDate } from "@/lib/dates";
import type { LocationId } from "@/lib/location";
import { cents, fromCents, laborFacts, round2, withOwnerFunding, type BookLine, type PaidFrom } from "@/lib/accounting";

export const PAY_METHODS = ["payroll", "cash", "mixed"] as const;
export type PayMethod = (typeof PAY_METHODS)[number];

export function parsePayMethod(value: string | null | undefined): PayMethod | null {
  return value === "payroll" || value === "cash" || value === "mixed" ? value : null;
}

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isCivilDate(value: string): boolean {
  const match = ISO.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** Sunday–Saturday week that contains a Phoenix civil date. */
export function payPeriodContaining(iso: string): { periodStart: string; periodEnd: string } | null {
  if (!isCivilDate(iso)) return null;
  const periodStart = phoenixSunday(iso);
  return { periodStart, periodEnd: shiftIsoDate(periodStart, 6) };
}

/** Non-zero dollars, at most two decimal places, within a million. */
export function parseMoney(raw: string): number | null {
  const trimmed = raw.trim().replace(/[$,]/g, "");
  if (!/^-?\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value === 0 || Math.abs(value) > 1_000_000) return null;
  return value;
}

export type EstimatedLaborDay = {
  locationId: LocationId;
  employeeId: string;
  periodStart: string;
  shiftId: string;
  date: string;
  hours: number;
  hourlyRate: number;
};

export type CashWagePosting = {
  id: string;
  locationId: LocationId;
  workerId: string;
  workerName: string;
  teamEmployeeId: string | null;
  periodStart: string;
  date: string;
  amount: number;
  note: string;
  paidFrom: PaidFrom;
};

export type CashPaySlice = {
  locationId: LocationId;
  periodStart: string;
  employeeId: string;
  amount: number;
};

export function estimateCoverKey(locationId: string, periodStart: string, employeeId: string): string {
  return `${locationId}|${periodStart}|${employeeId}`;
}

/**
 * Net cash for a person at one location in one pay week.
 * A net of zero means the payments cancelled, so the hours estimate stands.
 */
export function netCashForEstimate(payments: CashPaySlice[]): Map<string, number> {
  const nets = new Map<string, number>();
  for (const row of payments) {
    const key = estimateCoverKey(row.locationId, row.periodStart, row.employeeId);
    nets.set(key, (nets.get(key) ?? 0) + cents(row.amount));
  }
  const active = new Map<string, number>();
  for (const [key, net] of nets) {
    if (net !== 0) active.set(key, fromCents(net));
  }
  return active;
}

/**
 * Hours × rate posts to labor unless a cash payment already covers that
 * person, location, and pay week. The payment then posts instead, on its
 * own date, to account 5200. The other location is left alone.
 */
export function selectLaborLines(days: EstimatedLaborDay[], payments: CashWagePosting[]): BookLine[] {
  const covered = netCashForEstimate(
    payments.flatMap((payment) =>
      payment.teamEmployeeId
        ? [
            {
              locationId: payment.locationId,
              periodStart: payment.periodStart,
              employeeId: payment.teamEmployeeId,
              amount: payment.amount,
            },
          ]
        : [],
    ),
  );
  const lines: BookLine[] = [];
  for (const day of days) {
    if (covered.has(estimateCoverKey(day.locationId, day.periodStart, day.employeeId))) continue;
    lines.push(...laborFacts(day));
  }
  for (const payment of payments) {
    if (cents(payment.amount) === 0) continue;
    const note = payment.note.trim();
    lines.push(
      ...withOwnerFunding(
        {
          locationId: payment.locationId,
          date: payment.date,
          accountCode: "5200",
          amount: round2(payment.amount),
          source: "cash",
          sourceKey: `cashwage:${payment.id}`,
          memo: note || `Cash wages · ${payment.workerName}`,
          vendor: payment.workerName,
        },
        payment.paidFrom,
      ),
    );
  }
  return lines;
}
