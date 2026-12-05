import type { LocationId, LocationScope } from "@/lib/location";
import { locationIdsForScope } from "@/lib/location";
import { cents, fromCents, inRange, yearRange, type AccountKind, type DateRange } from "@/lib/accounting";

/**
 * Preparation figures for the accountant. Not a filed return.
 * Dates are America/Phoenix civil dates. Locations combine only when scope is all.
 */

/**
 * Chilakil is an LLC. How it is taxed is not confirmed, so the starting map is
 * Schedule C (single-member LLC). The owner can switch the preset to Form 1065
 * or Form 1120-S, and can still edit any line.
 */
export const TAX_PRESETS = ["schedule_c", "form_1065", "form_1120s"] as const;
export type TaxPreset = (typeof TAX_PRESETS)[number];

const SCHEDULE_C: Record<string, string> = {
  "4100": "Sch C · 1 Gross receipts",
  "4110": "Sch C · 1 Gross receipts",
  "4120": "Sch C · 1 Gross receipts",
  "4190": "Sch C · 2 Returns and allowances",
  "4191": "Sch C · 2 Returns and allowances",
  "5100": "Sch C · 36 Purchases",
  "5200": "Sch C · 26 Wages",
  "6100": "Sch C · 20b Rent",
  "6200": "Sch C · 25 Utilities",
  "6300": "Sch C · 10 Commissions and fees",
  "6310": "Sch C · 10 Commissions and fees",
  "6400": "Sch C · 22 Supplies",
  "6500": "Sch C · 8 Advertising",
  "6900": "Sch C · 27a Other expenses",
  "2100": "Not on Schedule C · tips payable",
  "2200": "Not on Schedule C · sales tax collected",
  "1300": "Not on Schedule C · cash memo",
  "3100": "Not on Schedule C · owner contribution",
};

const FORM_1065: Record<string, string> = {
  "4100": "1065 · 1a Gross receipts",
  "4110": "1065 · 1a Gross receipts",
  "4120": "1065 · 1a Gross receipts",
  "4190": "1065 · 1b Returns and allowances",
  "4191": "1065 · 1b Returns and allowances",
  "5100": "1065 · 2 Cost of goods sold",
  "5200": "1065 · 9 Salaries and wages",
  "6100": "1065 · 13 Rent",
  "6200": "1065 · 20 Other deductions · utilities",
  "6300": "1065 · 20 Other deductions · commissions and fees",
  "6310": "1065 · 20 Other deductions · commissions and fees",
  "6400": "1065 · 20 Other deductions · supplies",
  "6500": "1065 · 20 Other deductions · advertising",
  "6900": "1065 · 20 Other deductions",
  "2100": "Not on Form 1065 · tips payable",
  "2200": "Not on Form 1065 · sales tax collected",
  "1300": "Not on Form 1065 · cash memo",
  "3100": "Not on Form 1065 · owner contribution",
};

const FORM_1120S: Record<string, string> = {
  "4100": "1120-S · 1a Gross receipts",
  "4110": "1120-S · 1a Gross receipts",
  "4120": "1120-S · 1a Gross receipts",
  "4190": "1120-S · 1b Returns and allowances",
  "4191": "1120-S · 1b Returns and allowances",
  "5100": "1120-S · 2 Cost of goods sold",
  "5200": "1120-S · 8 Salaries and wages",
  "6100": "1120-S · 11 Rents",
  "6200": "1120-S · 19 Other deductions · utilities",
  "6300": "1120-S · 19 Other deductions · commissions and fees",
  "6310": "1120-S · 19 Other deductions · commissions and fees",
  "6400": "1120-S · 19 Other deductions · supplies",
  "6500": "1120-S · 19 Other deductions · advertising",
  "6900": "1120-S · 19 Other deductions",
  "2100": "Not on Form 1120-S · tips payable",
  "2200": "Not on Form 1120-S · sales tax collected",
  "1300": "Not on Form 1120-S · cash memo",
  "3100": "Not on Form 1120-S · owner contribution",
};

export const TAX_LINE_PRESETS: Record<TaxPreset, Record<string, string>> = {
  schedule_c: SCHEDULE_C,
  form_1065: FORM_1065,
  form_1120s: FORM_1120S,
};

/** Schedule C, the single-member LLC default. */
export const DEFAULT_TAX_LINES = SCHEDULE_C;

export function parseTaxPreset(value: string | null | undefined): TaxPreset {
  return value === "form_1065" || value === "form_1120s" ? value : "schedule_c";
}

export function presetLine(preset: TaxPreset, code: string): string {
  return TAX_LINE_PRESETS[preset][code] ?? "";
}

export function defaultTaxLine(code: string): string {
  return presetLine("schedule_c", code);
}

export type MappedAccount = { code: string; taxLine: string; custom: boolean };

/** Preset changes rewrite only lines the owner has not edited. */
export function accountsAfterPreset(accounts: MappedAccount[], preset: TaxPreset): MappedAccount[] {
  return accounts.map((account) => {
    if (account.custom) return account;
    const next = presetLine(preset, account.code);
    return next ? { ...account, taxLine: next, custom: false } : account;
  });
}

export type TaxMapEntry = {
  locationId: string;
  date: string;
  accountCode: string;
  taxLine: string;
  kind: AccountKind;
  amount: number;
};

export type TaxLineGroup = {
  taxLine: string;
  amount: number;
  role: "income" | "deduction" | "excluded";
};

function roleFor(kind: AccountKind): TaxLineGroup["role"] {
  if (kind === "income" || kind === "contra_income") return "income";
  if (kind === "cogs" || kind === "expense") return "deduction";
  return "excluded";
}

function signedForLine(kind: AccountKind, amount: number): number {
  if (kind === "contra_income") return -cents(amount);
  return cents(amount);
}

/** Roll ledger amounts into the account's current tax-line label. */
export function groupByTaxLine(entries: TaxMapEntry[], scope: LocationScope, range: DateRange): TaxLineGroup[] {
  const allowed = new Set(locationIdsForScope(scope));
  const groups = new Map<string, { cents: number; role: TaxLineGroup["role"] }>();
  for (const entry of entries) {
    if (!allowed.has(entry.locationId as LocationId) || !inRange(entry.date, range)) continue;
    const taxLine = entry.taxLine.trim() || "Unmapped";
    const role = roleFor(entry.kind);
    const current = groups.get(taxLine) ?? { cents: 0, role };
    current.cents += signedForLine(entry.kind, entry.amount);
    groups.set(taxLine, current);
  }
  return [...groups.entries()]
    .map(([taxLine, group]) => ({ taxLine, amount: fromCents(group.cents), role: group.role }))
    .sort((a, b) => a.taxLine.localeCompare(b.taxLine));
}

export type TptRow = {
  locationId: LocationId;
  date: string;
  /** square: the restaurant remits. ubereats and doordash: the marketplace remits. */
  source: "square" | "ubereats" | "doordash";
  amount: number;
};

export type TptBucket = {
  key: string;
  square: number;
  uber: number;
  doordash: number;
  restaurantOwes: number;
  marketplaceRemits: number;
};

export type TptReport = {
  scope: LocationScope;
  combined: boolean;
  year: number;
  months: TptBucket[];
  quarters: TptBucket[];
  yearTotal: TptBucket;
  /** DoorDash remits Arizona TPT as a marketplace facilitator. The weekly file Owner imports has no tax column. */
  doorDashNote: true;
};

function emptyBucket(key: string): TptBucket {
  return { key, square: 0, uber: 0, doordash: 0, restaurantOwes: 0, marketplaceRemits: 0 };
}

function addTpt(bucket: TptBucket, source: TptRow["source"], amount: number) {
  const value = cents(amount);
  if (source === "square") bucket.square += value;
  if (source === "ubereats") bucket.uber += value;
  if (source === "doordash") bucket.doordash += value;
  bucket.restaurantOwes = bucket.square;
  bucket.marketplaceRemits = bucket.uber + bucket.doordash;
}

function finish(bucket: TptBucket): TptBucket {
  return {
    ...bucket,
    square: fromCents(bucket.square),
    uber: fromCents(bucket.uber),
    doordash: fromCents(bucket.doordash),
    restaurantOwes: fromCents(bucket.restaurantOwes),
    marketplaceRemits: fromCents(bucket.marketplaceRemits),
  };
}

/** Arizona TPT collected. Marketplace tax is listed and is not what the restaurant remits. */
export function tptReport(rows: TptRow[], scope: LocationScope, year: number): TptReport {
  const allowed = new Set(locationIdsForScope(scope));
  const range = yearRange(year);
  const months = new Map<string, TptBucket>();
  const quarters = new Map<string, TptBucket>();
  const yearTotal = emptyBucket(String(year));
  for (let month = 1; month <= 12; month += 1) {
    const key = `${year}-${String(month).padStart(2, "0")}`;
    months.set(key, emptyBucket(key));
    const quarter = `Q${Math.floor((month - 1) / 3) + 1}`;
    if (!quarters.has(quarter)) quarters.set(quarter, emptyBucket(quarter));
  }
  for (const row of rows) {
    if (!allowed.has(row.locationId) || !inRange(row.date, range)) continue;
    const monthKey = row.date.slice(0, 7);
    const month = Number(row.date.slice(5, 7));
    const quarter = `Q${Math.floor((month - 1) / 3) + 1}`;
    addTpt(months.get(monthKey) ?? emptyBucket(monthKey), row.source, row.amount);
    addTpt(quarters.get(quarter) ?? emptyBucket(quarter), row.source, row.amount);
    addTpt(yearTotal, row.source, row.amount);
  }
  return {
    scope,
    combined: scope === "all",
    year,
    months: [...months.values()].map(finish),
    quarters: [...quarters.values()].map(finish),
    yearTotal: finish(yearTotal),
    doorDashNote: true,
  };
}

export type PayrollDay = {
  locationId: LocationId;
  employeeId: string;
  employeeName: string;
  date: string;
  hours: number;
  hourlyRate: number;
};

export type PayrollPerson = { employeeId: string; employeeName: string; locationId: LocationId; hours: number; pay: number };

export type PayrollSummary = {
  scope: LocationScope;
  combined: boolean;
  hours: number;
  pay: number;
  people: PayrollPerson[];
  byLocation: { locationId: LocationId; hours: number; pay: number }[];
};

export function payrollSummary(days: PayrollDay[], scope: LocationScope, year: number): PayrollSummary {
  const allowed = new Set(locationIdsForScope(scope));
  const range = yearRange(year);
  const people = new Map<string, { employeeId: string; employeeName: string; locationId: LocationId; hours: number; pay: number }>();
  const byLocation = new Map<LocationId, { hours: number; pay: number }>();
  for (const id of locationIdsForScope(scope)) byLocation.set(id, { hours: 0, pay: 0 });
  for (const day of days) {
    if (!allowed.has(day.locationId) || !inRange(day.date, range)) continue;
    const pay = cents(day.hours * day.hourlyRate);
    const hours = cents(day.hours);
    const key = `${day.locationId}:${day.employeeId}`;
    const person = people.get(key) ?? {
      employeeId: day.employeeId,
      employeeName: day.employeeName,
      locationId: day.locationId,
      hours: 0,
      pay: 0,
    };
    person.hours += hours;
    person.pay += pay;
    people.set(key, person);
    const place = byLocation.get(day.locationId) ?? { hours: 0, pay: 0 };
    place.hours += hours;
    place.pay += pay;
    byLocation.set(day.locationId, place);
  }
  const listed = [...people.values()]
    .map((person) => ({ ...person, hours: fromCents(person.hours), pay: fromCents(person.pay) }))
    .sort((a, b) => b.pay - a.pay || a.employeeName.localeCompare(b.employeeName));
  const places = [...byLocation.entries()].map(([locationId, totals]) => ({
    locationId,
    hours: fromCents(totals.hours),
    pay: fromCents(totals.pay),
  }));
  return {
    scope,
    combined: scope === "all",
    hours: fromCents(places.reduce((sum, place) => sum + cents(place.hours), 0)),
    pay: fromCents(places.reduce((sum, place) => sum + cents(place.pay), 0)),
    people: listed,
    byLocation: places,
  };
}

export const CASH_WAGE_SHEET = "Pagos en efectivo";
export const OWNER_CONTRIBUTION_SHEET = "Aportaciones del dueño";

export type ContributionInput = { locationId: string; date: string; amount: number };

export type OwnerContributionReport = {
  scope: LocationScope;
  combined: boolean;
  yearTotal: number;
  byLocation: { locationId: LocationId; amount: number }[];
  quarters: { quarter: "Q1" | "Q2" | "Q3" | "Q4"; amount: number }[];
};

/** Owner capital put in during the year, by the Phoenix date of the payment. Not profit. */
export function ownerContributions(rows: ContributionInput[], scope: LocationScope, year: number): OwnerContributionReport {
  const allowed = new Set(locationIdsForScope(scope));
  const range = yearRange(year);
  const ids = locationIdsForScope(scope);
  const byLocation = new Map<LocationId, number>(ids.map((id) => [id, 0]));
  const quarters = [0, 0, 0, 0];
  for (const row of rows) {
    if (!allowed.has(row.locationId as LocationId) || !inRange(row.date, range)) continue;
    const month = Number(row.date.slice(5, 7));
    if (month < 1 || month > 12) continue;
    const value = cents(row.amount);
    byLocation.set(row.locationId as LocationId, (byLocation.get(row.locationId as LocationId) ?? 0) + value);
    quarters[Math.floor((month - 1) / 3)] += value;
  }
  return {
    scope,
    combined: scope === "all",
    yearTotal: fromCents([...byLocation.values()].reduce((sum, value) => sum + value, 0)),
    byLocation: [...byLocation.entries()].map(([locationId, amount]) => ({ locationId, amount: fromCents(amount) })),
    quarters: (["Q1", "Q2", "Q3", "Q4"] as const).map((quarter, index) => ({ quarter, amount: fromCents(quarters[index]) })),
  };
}

export type CashWageInput = {
  workerId: string;
  workerName: string;
  locationId: string;
  date: string;
  amount: number;
};

export type CashWageQuarterTotal = { quarter: "Q1" | "Q2" | "Q3" | "Q4"; amount: number };

export type CashWageWorkerYear = {
  workerId: string;
  workerName: string;
  quarters: CashWageQuarterTotal[];
  yearTotal: number;
  /** The accountant decides W-2 or 1099. The books only flag the cash. */
  reportFlag: true;
};

export type CashWageReport = {
  scope: LocationScope;
  combined: boolean;
  workers: CashWageWorkerYear[];
  yearTotal: number;
};

const QUARTERS = ["Q1", "Q2", "Q3", "Q4"] as const;

/** Cash wages per person, by the Phoenix date the cash was paid. */
export function cashWageReport(rows: CashWageInput[], scope: LocationScope, year: number): CashWageReport {
  const allowed = new Set(locationIdsForScope(scope));
  const range = yearRange(year);
  const people = new Map<string, { workerId: string; workerName: string; quarters: number[] }>();
  for (const row of rows) {
    if (!allowed.has(row.locationId as LocationId) || !inRange(row.date, range)) continue;
    const month = Number(row.date.slice(5, 7));
    if (month < 1 || month > 12) continue;
    const person = people.get(row.workerId) ?? {
      workerId: row.workerId,
      workerName: row.workerName,
      quarters: [0, 0, 0, 0],
    };
    person.workerName = row.workerName;
    person.quarters[Math.floor((month - 1) / 3)] += cents(row.amount);
    people.set(row.workerId, person);
  }
  const workers = [...people.values()]
    .map((person) => {
      const quarters = QUARTERS.map((quarter, index) => ({ quarter, amount: fromCents(person.quarters[index]) }));
      const yearTotal = fromCents(person.quarters.reduce((sum, value) => sum + value, 0));
      return { workerId: person.workerId, workerName: person.workerName, quarters, yearTotal, reportFlag: true as const };
    })
    .filter((person) => cents(person.yearTotal) !== 0)
    .sort((a, b) => b.yearTotal - a.yearTotal || a.workerName.localeCompare(b.workerName));
  return {
    scope,
    combined: scope === "all",
    workers,
    yearTotal: fromCents(workers.reduce((sum, person) => sum + cents(person.yearTotal), 0)),
  };
}

export const FORM_1099_THRESHOLD = 600;

export type VendorPayment = { locationId: string; date: string; vendor: string; amount: number; kind: AccountKind };

export type VendorTotal = { vendor: string; amount: number; form1099: boolean };

export function vendorTotals(payments: VendorPayment[], scope: LocationScope, year: number): VendorTotal[] {
  const allowed = new Set(locationIdsForScope(scope));
  const range = yearRange(year);
  const totals = new Map<string, number>();
  for (const payment of payments) {
    if (!allowed.has(payment.locationId as LocationId) || !inRange(payment.date, range)) continue;
    if (payment.kind !== "expense" && payment.kind !== "cogs") continue;
    const vendor = payment.vendor.trim();
    if (!vendor) continue;
    totals.set(vendor, (totals.get(vendor) ?? 0) + cents(payment.amount));
  }
  return [...totals.entries()]
    .map(([vendor, amount]) => ({ vendor, amount: fromCents(amount), form1099: amount >= FORM_1099_THRESHOLD * 100 }))
    .sort((a, b) => b.amount - a.amount || a.vendor.localeCompare(b.vendor));
}
