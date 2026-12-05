import type { LocationId } from "@/lib/location";
import { cents, fromCents, CHECKING_ACCOUNT, type BookLine, type PaidFrom } from "@/lib/accounting";

/**
 * Square Checking activity. Square's public API lists payouts into a bank
 * account. It does not list debit-card, ACH, or bill-pay lines on Square Checking.
 * Those come from the CSV the owner exports. Column names are mapped because
 * Square does not publish a fixed header.
 */

export type ColumnMap = {
  date: string;
  description: string;
  amount: string;
  debit: string;
  credit: string;
};

export const DEFAULT_COLUMN_MAP: ColumnMap = {
  date: "Date",
  description: "Description",
  amount: "Amount",
  debit: "",
  credit: "",
};

export type BankDraft = {
  date: string;
  description: string;
  amount: number;
  fingerprint: string;
};

export type BankRule = {
  keyword: string;
  accountCode: string;
  locationId: LocationId | "";
};

export const BUILTIN_BANK_RULES: BankRule[] = [
  { keyword: "square", accountCode: CHECKING_ACCOUNT, locationId: "" },
  { keyword: "rent", accountCode: "6100", locationId: "" },
  { keyword: "srp", accountCode: "6200", locationId: "" },
  { keyword: "aps", accountCode: "6200", locationId: "" },
  { keyword: "utility", accountCode: "6200", locationId: "" },
  { keyword: "shamrock", accountCode: "5100", locationId: "" },
  { keyword: "sysco", accountCode: "5100", locationId: "" },
  { keyword: "restaurant depot", accountCode: "5100", locationId: "" },
  { keyword: "gusto", accountCode: "5200", locationId: "" },
];

export type MatchKind = "payout" | "expense";

export type MatchCandidate = {
  id: string;
  locationId: LocationId;
  date: string;
  /** Payouts are deposits (positive). Expenses are costs (positive). */
  amount: number;
  kind: MatchKind;
  label: string;
};

export type BankMatch = { fingerprint: string; candidate: MatchCandidate };

/** Split a CSV, including quoted commas and quotes. */
export function parseCsvTable(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else quoted = false;
      } else cell += char;
      continue;
    }
    if (char === '"') {
      quoted = true;
      continue;
    }
    if (char === ",") {
      row.push(cell);
      cell = "";
      continue;
    }
    if (char === "\n") {
      row.push(cell);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      cell = "";
      continue;
    }
    cell += char;
  }
  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
}

export function parseMoneyCell(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const negative = /^\(.*\)$/.test(trimmed);
  const cleaned = trimmed.replace(/[$,()\s]/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value)) return null;
  return negative ? -Math.abs(value) : value;
}

export function parseCivilDate(raw: string): string | null {
  const trimmed = raw.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (iso) return realDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (us) return realDate(Number(us[3]), Number(us[1]), Number(us[2]));
  return null;
}

function realDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function parseBankCsv(text: string, columns: ColumnMap): { rows: Omit<BankDraft, "fingerprint">[]; errors: string[] } {
  const table = parseCsvTable(text);
  if (table.length === 0) return { rows: [], errors: ["empty"] };
  const header = table[0].map((cell) => cell.trim().toLowerCase());
  const index = (name: string) => (name.trim() ? header.indexOf(name.trim().toLowerCase()) : -1);
  const dateIndex = index(columns.date);
  const descriptionIndex = index(columns.description);
  const amountIndex = index(columns.amount);
  const debitIndex = index(columns.debit);
  const creditIndex = index(columns.credit);
  const errors: string[] = [];
  if (dateIndex < 0) errors.push("date");
  if (descriptionIndex < 0) errors.push("description");
  if (amountIndex < 0 && (debitIndex < 0 || creditIndex < 0)) errors.push("amount");
  if (errors.length > 0) return { rows: [], errors };
  const rows: Omit<BankDraft, "fingerprint">[] = [];
  for (const line of table.slice(1)) {
    const date = parseCivilDate(line[dateIndex] ?? "");
    const description = (line[descriptionIndex] ?? "").trim();
    if (!date || !description) continue;
    let amount: number | null;
    if (debitIndex >= 0 && creditIndex >= 0) {
      const debit = parseMoneyCell(line[debitIndex] ?? "") ?? 0;
      const credit = parseMoneyCell(line[creditIndex] ?? "") ?? 0;
      if (debit === 0 && credit === 0) continue;
      amount = fromCents(cents(credit) - cents(Math.abs(debit)));
    } else {
      amount = parseMoneyCell(line[amountIndex] ?? "");
    }
    if (amount == null || cents(amount) === 0) continue;
    rows.push({ date, description, amount });
  }
  return { rows, errors: [] };
}

export function baseFingerprint(row: { date: string; description: string; amount: number }): string {
  const text = row.description.trim().toLowerCase().replace(/\s+/g, " ");
  return `${row.date}|${cents(row.amount)}|${text}`;
}

/**
 * Number repeated lines inside one file. The first copy has no suffix.
 * Uploading the same export again produces the same fingerprints, so those
 * rows are skipped. A file that contains one more copy of the same line
 * adds only that extra copy.
 */
export function assignFingerprints(rows: Omit<BankDraft, "fingerprint">[]): BankDraft[] {
  const counts = new Map<string, number>();
  return rows.map((row) => {
    const base = baseFingerprint(row);
    const n = (counts.get(base) ?? 0) + 1;
    counts.set(base, n);
    return { ...row, fingerprint: n === 1 ? base : `${base}#${n}` };
  });
}

export function unseenDrafts(rows: BankDraft[], existing: Set<string>): BankDraft[] {
  return rows.filter((row) => !existing.has(row.fingerprint));
}

export function suggestCategory(
  description: string,
  rules: BankRule[],
  fallbackLocation: LocationId,
): { accountCode: string; locationId: LocationId; keyword: string } {
  const text = description.toLowerCase();
  const rule = rules.find((item) => item.keyword.trim() && text.includes(item.keyword.trim().toLowerCase()));
  const locationId = rule?.locationId === "glendale" || rule?.locationId === "avondale" ? rule.locationId : fallbackLocation;
  return { accountCode: rule?.accountCode ?? "", locationId, keyword: rule?.keyword ?? "" };
}

function daysApart(a: string, b: string): number {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  return Math.abs(Math.round((Date.UTC(ay, am - 1, ad) - Date.UTC(by, bm - 1, bd)) / 86_400_000));
}

/**
 * Link a checking line to a Square payout or a cost already in the books.
 * Same location, same cents, within three days. Each candidate is used once.
 * A withdrawal matches a positive expense. A deposit matches a positive payout.
 */
export function matchBankLines(
  lines: { fingerprint: string; locationId: LocationId; date: string; amount: number }[],
  candidates: MatchCandidate[],
): BankMatch[] {
  const used = new Set<string>();
  const matches: BankMatch[] = [];
  const ordered = [...lines].sort((a, b) => a.date.localeCompare(b.date) || a.fingerprint.localeCompare(b.fingerprint));
  for (const line of ordered) {
    const wanted = cents(line.amount);
    const pool = candidates
      .filter((candidate) => {
        if (used.has(`${candidate.kind}:${candidate.id}`)) return false;
        if (candidate.locationId !== line.locationId) return false;
        if (daysApart(candidate.date, line.date) > 3) return false;
        if (candidate.kind === "payout") return cents(candidate.amount) === wanted && wanted > 0;
        return cents(candidate.amount) === -wanted && wanted < 0;
      })
      .sort((a, b) => daysApart(a.date, line.date) - daysApart(b.date, line.date) || a.id.localeCompare(b.id));
    const hit = pool[0];
    if (!hit) continue;
    used.add(`${hit.kind}:${hit.id}`);
    matches.push({ fingerprint: line.fingerprint, candidate: hit });
  }
  return matches;
}

export type ReconcileInput = {
  starting: number;
  statementEnding: number | null;
  lines: { amount: number; included: boolean }[];
};

export type Reconciliation = {
  starting: number;
  deposits: number;
  expenses: number;
  ending: number;
  statementEnding: number | null;
  difference: number | null;
  pending: number;
};

/** Checked lines move the balance. Pending lines are counted and left out. */
export function reconcileMonth(input: ReconcileInput): Reconciliation {
  let deposits = 0;
  let expenses = 0;
  let signed = 0;
  let pending = 0;
  for (const line of input.lines) {
    if (!line.included) {
      pending += 1;
      continue;
    }
    const value = cents(line.amount);
    signed += value;
    if (value > 0) deposits += value;
    if (value < 0) expenses += -value;
  }
  const ending = fromCents(cents(input.starting) + signed);
  const difference = input.statementEnding == null ? null : fromCents(cents(ending) - cents(input.statementEnding));
  return {
    starting: roundMoney(input.starting),
    deposits: fromCents(deposits),
    expenses: fromCents(expenses),
    ending,
    statementEnding: input.statementEnding == null ? null : roundMoney(input.statementEnding),
    difference,
    pending,
  };
}

function roundMoney(amount: number): number {
  return fromCents(cents(amount));
}

export type SalesDay = { locationId: LocationId; date: string; netSales: number; tips: number; tax: number; cardFees: number };
export type PayoutDeposit = { locationId: LocationId; arrivalDate: string; amount: number; status: string; destinationType: string };

/**
 * What Square should have deposited versus payouts that arrived at the bank.
 * Expected cash is net sales plus tips plus tax, minus card fees already in Owner.
 * The cutoff is not a Phoenix calendar day, so a difference is shown, not hidden.
 */
export function payoutGap(
  payouts: PayoutDeposit[],
  days: SalesDay[],
  scopeIds: LocationId[],
  range: { start: string; end: string },
): { locationId: LocationId; deposits: number; expected: number; gap: number }[] {
  return scopeIds.map((locationId) => {
    let deposits = 0;
    for (const payout of payouts) {
      if (payout.locationId !== locationId || payout.status !== "PAID") continue;
      if (payout.destinationType && payout.destinationType !== "BANK_ACCOUNT") continue;
      if (payout.arrivalDate < range.start || payout.arrivalDate > range.end) continue;
      deposits += cents(payout.amount);
    }
    let expected = 0;
    for (const day of days) {
      if (day.locationId !== locationId || day.date < range.start || day.date > range.end) continue;
      expected += cents(day.netSales) + cents(day.tips) + cents(day.tax) - cents(day.cardFees);
    }
    return { locationId, deposits: fromCents(deposits), expected: fromCents(expected), gap: fromCents(deposits - expected) };
  });
}

/** A paid bank payout is a deposit to Square Checking, not a sale. */
export function payoutLedgerLine(payout: {
  locationId: LocationId;
  squarePayoutId: string;
  arrivalDate: string;
  amount: number;
  status: string;
  destinationType: string;
}): BookLine[] {
  if (payout.destinationType && payout.destinationType !== "BANK_ACCOUNT") return [];
  const paid = payout.status === "PAID" ? fromCents(cents(payout.amount)) : 0;
  if (payout.status !== "PAID" && payout.status !== "FAILED") return [];
  if (payout.status === "PAID" && cents(paid) === 0) return [];
  return [
    {
      locationId: payout.locationId,
      date: payout.arrivalDate,
      accountCode: CHECKING_ACCOUNT,
      amount: paid,
      source: "square",
      sourceKey: `square-payout:${payout.squarePayoutId}`,
      memo: "Square payout to checking",
      paidFrom: "business" satisfies PaidFrom,
    },
  ];
}

export function importStatus(
  months: string[],
  rows: { locationId: LocationId; date: string; status: string }[],
  locationId: LocationId,
): { month: string; imported: boolean; pending: number }[] {
  return months.map((month) => {
    const mine = rows.filter((row) => row.locationId === locationId && row.date.startsWith(month));
    return { month, imported: mine.length > 0, pending: mine.filter((row) => row.status === "pending").length };
  });
}
