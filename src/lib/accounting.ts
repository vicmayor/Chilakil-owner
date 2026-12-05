import type { LocationId, LocationScope } from "@/lib/location";
import { locationIdsForScope } from "@/lib/location";

/**
 * Phase 1 books. Dates are America/Phoenix civil dates (YYYY-MM-DD), the same
 * calendar the rest of Owner already stores. Arizona does not observe DST.
 * Tips and sales tax are liabilities. App payouts are cash memos.
 * Nothing in this file deletes a row.
 */

export const ACCOUNT_KINDS = ["income", "contra_income", "cogs", "expense", "liability", "equity", "asset", "memo"] as const;
export type AccountKind = (typeof ACCOUNT_KINDS)[number];

export type AccountDef = {
  code: string;
  nameEs: string;
  nameEn: string;
  kind: AccountKind;
  sortOrder: number;
};

export const DEFAULT_ACCOUNTS: AccountDef[] = [
  { code: "4100", nameEs: "Ventas Square", nameEn: "Square sales", kind: "income", sortOrder: 10 },
  { code: "4110", nameEs: "Ventas DoorDash", nameEn: "DoorDash sales", kind: "income", sortOrder: 20 },
  { code: "4120", nameEs: "Ventas Uber Eats", nameEn: "Uber Eats sales", kind: "income", sortOrder: 30 },
  { code: "4190", nameEs: "Descuentos", nameEn: "Discounts", kind: "contra_income", sortOrder: 40 },
  { code: "4191", nameEs: "Reembolsos", nameEn: "Refunds", kind: "contra_income", sortOrder: 50 },
  { code: "2100", nameEs: "Propinas por pagar", nameEn: "Tips payable", kind: "liability", sortOrder: 60 },
  { code: "2200", nameEs: "Impuesto de ventas por pagar", nameEn: "Sales tax payable", kind: "liability", sortOrder: 70 },
  { code: "5100", nameEs: "Costo de comida", nameEn: "Food cost", kind: "cogs", sortOrder: 80 },
  { code: "5200", nameEs: "Nómina", nameEn: "Labor", kind: "expense", sortOrder: 90 },
  { code: "6100", nameEs: "Renta", nameEn: "Rent", kind: "expense", sortOrder: 100 },
  { code: "6200", nameEs: "Servicios", nameEn: "Utilities", kind: "expense", sortOrder: 110 },
  { code: "6300", nameEs: "Comisiones de apps", nameEn: "Delivery-app commissions", kind: "expense", sortOrder: 120 },
  { code: "6310", nameEs: "Comisiones de tarjeta", nameEn: "Card processing fees", kind: "expense", sortOrder: 130 },
  { code: "6400", nameEs: "Suministros", nameEn: "Supplies", kind: "expense", sortOrder: 140 },
  { code: "6500", nameEs: "Marketing", nameEn: "Marketing", kind: "expense", sortOrder: 150 },
  { code: "6900", nameEs: "Otros gastos", nameEn: "Other expenses", kind: "expense", sortOrder: 160 },
  { code: "1300", nameEs: "Pagos de apps", nameEn: "App payouts", kind: "memo", sortOrder: 170 },
  { code: "3100", nameEs: "Aportaciones del dueño", nameEn: "Owner contributions", kind: "equity", sortOrder: 180 },
  { code: "1010", nameEs: "Square Checking", nameEn: "Square Checking", kind: "asset", sortOrder: 5 },
];

/** Deposits Square sends to Square Checking. Not sales. */
export const CHECKING_ACCOUNT = "1010";

/** Capital the owner put in. Not income, and not a bank withdrawal. */
export const EQUITY_ACCOUNT = "3100";

export type PaidFrom = "business" | "owner";

export function isPaidFrom(value: string | null | undefined): value is PaidFrom {
  return value === "business" || value === "owner";
}

export type PeriodView = "month" | "quarter" | "year";

export type DateRange = { start: string; end: string };

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

export function cents(amount: number): number {
  return Math.round(amount * 100);
}

export function fromCents(centsAmount: number): number {
  return centsAmount / 100;
}

export function round2(amount: number): number {
  return fromCents(cents(amount));
}

/** Inclusive list of Phoenix civil dates. */
export function datesInclusive(start: string, end: string): string[] {
  if (start > end) return [];
  const out: string[] = [];
  let cursor = start;
  while (cursor <= end && out.length < 4000) {
    out.push(cursor);
    cursor = shiftIso(cursor, 1);
  }
  return out;
}

export function shiftIso(iso: string, deltaDays: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  const yyyy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function lastDay(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function monthRange(year: number, month: number): DateRange {
  const mm = String(month).padStart(2, "0");
  return { start: `${year}-${mm}-01`, end: `${year}-${mm}-${String(lastDay(year, month)).padStart(2, "0")}` };
}

export function quarterRange(year: number, quarter: number): DateRange {
  const startMonth = (quarter - 1) * 3 + 1;
  const endMonth = startMonth + 2;
  return { start: monthRange(year, startMonth).start, end: monthRange(year, endMonth).end };
}

export function yearRange(year: number): DateRange {
  return { start: `${year}-01-01`, end: `${year}-12-31` };
}

export function inRange(date: string, range: DateRange): boolean {
  return date >= range.start && date <= range.end;
}

export type PeriodAnchor = { view: PeriodView; year: number; month: number; quarter: number };

export function parsePeriod(viewRaw: string | undefined, atRaw: string | undefined, today: string): PeriodAnchor {
  const view: PeriodView = viewRaw === "quarter" || viewRaw === "year" ? viewRaw : "month";
  const [ty, tm] = today.split("-").map(Number);
  if (view === "year") {
    const year = /^\d{4}$/.test(atRaw ?? "") ? Number(atRaw) : ty;
    return { view, year, month: 1, quarter: 1 };
  }
  if (view === "quarter") {
    const match = /^(\d{4})-Q([1-4])$/.exec(atRaw ?? "");
    if (match) return { view, year: Number(match[1]), month: 1, quarter: Number(match[2]) };
    return { view, year: ty, month: tm, quarter: Math.floor((tm - 1) / 3) + 1 };
  }
  const match = /^(\d{4})-(\d{2})$/.exec(atRaw ?? "");
  if (match) {
    const month = Number(match[2]);
    if (month >= 1 && month <= 12) return { view, year: Number(match[1]), month, quarter: Math.floor((month - 1) / 3) + 1 };
  }
  return { view, year: ty, month: tm, quarter: Math.floor((tm - 1) / 3) + 1 };
}

export function periodRange(anchor: PeriodAnchor): DateRange {
  if (anchor.view === "year") return yearRange(anchor.year);
  if (anchor.view === "quarter") return quarterRange(anchor.year, anchor.quarter);
  return monthRange(anchor.year, anchor.month);
}

export function shiftAnchor(anchor: PeriodAnchor, delta: number): PeriodAnchor {
  if (anchor.view === "year") return { ...anchor, year: anchor.year + delta };
  if (anchor.view === "quarter") {
    const index = anchor.year * 4 + (anchor.quarter - 1) + delta;
    const year = Math.floor(index / 4);
    const quarter = (index % 4) + 1;
    return { ...anchor, year, quarter };
  }
  const index = anchor.year * 12 + (anchor.month - 1) + delta;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return { ...anchor, year, month, quarter: Math.floor((month - 1) / 3) + 1 };
}

export function anchorParam(anchor: PeriodAnchor): string {
  if (anchor.view === "year") return String(anchor.year);
  if (anchor.view === "quarter") return `${anchor.year}-Q${anchor.quarter}`;
  return `${anchor.year}-${String(anchor.month).padStart(2, "0")}`;
}

/** Split a dollar amount across dates. The last day absorbs the rounding remainder. */
export function splitCents(total: number, parts: number): number[] {
  if (parts <= 0) return [];
  const totalCents = cents(total);
  const base = Math.trunc(totalCents / parts);
  const remainder = totalCents - base * parts;
  return Array.from({ length: parts }, (_, index) => fromCents(base + (index === parts - 1 ? remainder : 0)));
}

export type BookLine = {
  locationId: LocationId;
  date: string;
  accountCode: string;
  amount: number;
  source: "square" | "doordash" | "ubereats" | "labor" | "cash" | "manual" | "equity" | "adjustment" | "ads";
  sourceKey: string;
  memo: string;
  vendor?: string | null;
  paidFrom?: PaidFrom;
  receipt?: { name: string; mime: string; data: Uint8Array } | null;
};

/**
 * A cost paid from the owner's pocket stays on the P&L and also posts
 * the same amount to owner equity, so the books do not expect it in the bank.
 * Business funds post only the cost.
 */
export function withOwnerFunding(line: BookLine, paidFrom: PaidFrom): BookLine[] {
  const funded = { ...line, paidFrom };
  if (paidFrom !== "owner" || cents(line.amount) === 0) return [funded];
  return [
    funded,
    {
      locationId: line.locationId,
      date: line.date,
      accountCode: EQUITY_ACCOUNT,
      amount: line.amount,
      source: "equity",
      sourceKey: `equity:${line.sourceKey}`,
      memo: line.memo ? `Owner contribution · ${line.memo}` : "Owner contribution",
      vendor: line.vendor ?? null,
      paidFrom: "owner",
    },
  ];
}

export type SquareDayInput = {
  locationId: LocationId;
  date: string;
  netSales: number;
  discounts: number;
  refunds: number;
  tips: number;
  tax: number | null;
  inStoreGross: number | null;
  inStoreFees: number;
  doorDashGross: number | null;
  uberEatsGross: number | null;
  grubhubGross: number | null;
};

/**
 * Square income is in-store plus Grubhub. DoorDash and Uber Eats sales are
 * recognized from their weekly statements so commissions are not counted twice.
 * When the day has no channel split, income is net sales plus discounts and
 * refunds (those two are posted as contra accounts).
 * Tips and tax never hit income.
 */
export function squareFacts(row: SquareDayInput): BookLine[] {
  const split =
    row.inStoreGross != null || row.doorDashGross != null || row.uberEatsGross != null || row.grubhubGross != null;
  const sales = split ? (row.inStoreGross ?? 0) + (row.grubhubGross ?? 0) : row.netSales + row.discounts + row.refunds;
  const lines: BookLine[] = [];
  const push = (accountCode: string, amount: number, suffix: string, memo: string) => {
    if (cents(amount) === 0) return;
    lines.push({
      locationId: row.locationId,
      date: row.date,
      accountCode,
      amount: round2(amount),
      source: "square",
      sourceKey: `square:${row.locationId}:${row.date}:${suffix}`,
      memo,
    });
  };
  push("4100", sales, "sales", "Square sales");
  push("4190", row.discounts, "discounts", "Discounts");
  push("4191", row.refunds, "refunds", "Refunds");
  push("2100", row.tips, "tips", "Tips");
  push("2200", row.tax ?? 0, "tax", "Sales tax");
  push("6310", row.inStoreFees, "fees", "Square card fees");
  return lines;
}

export type DoorDashWeekInput = {
  locationId: LocationId;
  weekStart: string;
  weekEnd: string;
  subtotal: number;
  commission: number;
  marketingFees: number;
  errorCharges: number;
  adjustments: number;
  netPayout: number;
};

export type UberWeekInput = {
  locationId: LocationId;
  weekStart: string;
  weekEnd: string;
  subtotal: number;
  tax: number;
  commission: number;
  marketingFees: number;
  promoFees: number;
  adjustments: number;
  errorCharges: number | null;
  netPayout: number;
};

export type LaborDayInput = {
  locationId: LocationId;
  employeeId: string;
  shiftId: string;
  date: string;
  hours: number;
  hourlyRate: number;
};

function datedLines(
  source: BookLine["source"],
  locationId: LocationId,
  weekStart: string,
  weekEnd: string,
  accountCode: string,
  total: number,
  suffix: string,
  memo: string,
): BookLine[] {
  const days = datesInclusive(weekStart, weekEnd);
  if (days.length === 0 || cents(total) === 0) return [];
  return splitCents(total, days.length).flatMap((amount, index) => {
    if (cents(amount) === 0) return [];
    const date = days[index];
    return [
      {
        locationId,
        date,
        accountCode,
        amount,
        source,
        sourceKey: `${source}:${locationId}:${weekStart}:${suffix}:${date}`,
        memo,
      },
    ];
  });
}

/** DoorDash stores costs as positive numbers. */
export function doorDashFacts(week: DoorDashWeekInput): BookLine[] {
  return [
    ...datedLines("doordash", week.locationId, week.weekStart, week.weekEnd, "4110", week.subtotal, "sales", "DoorDash sales"),
    ...datedLines("doordash", week.locationId, week.weekStart, week.weekEnd, "6300", week.commission, "commission", "DoorDash commission"),
    ...datedLines("doordash", week.locationId, week.weekStart, week.weekEnd, "6300", week.marketingFees, "marketing", "DoorDash marketing"),
    ...datedLines("doordash", week.locationId, week.weekStart, week.weekEnd, "6300", week.errorCharges, "errors", "DoorDash error charges"),
    ...datedLines("doordash", week.locationId, week.weekStart, week.weekEnd, "6300", week.adjustments, "adjustments", "DoorDash adjustments"),
    ...datedLines("doordash", week.locationId, week.weekStart, week.weekEnd, "1300", week.netPayout, "payout", "DoorDash payout"),
  ];
}

/** Uber stores deductions as negative numbers. Tax is a liability, not income. */
export function uberFacts(week: UberWeekInput): BookLine[] {
  const cost = (value: number) => round2(-value);
  return [
    ...datedLines("ubereats", week.locationId, week.weekStart, week.weekEnd, "4120", week.subtotal, "sales", "Uber Eats sales"),
    ...datedLines("ubereats", week.locationId, week.weekStart, week.weekEnd, "2200", week.tax, "tax", "Uber Eats tax"),
    ...datedLines("ubereats", week.locationId, week.weekStart, week.weekEnd, "6300", cost(week.commission), "commission", "Uber Eats commission"),
    ...datedLines("ubereats", week.locationId, week.weekStart, week.weekEnd, "6300", cost(week.marketingFees), "marketing", "Uber Eats marketing"),
    ...datedLines("ubereats", week.locationId, week.weekStart, week.weekEnd, "6300", cost(week.promoFees), "promo", "Uber Eats promo"),
    ...datedLines("ubereats", week.locationId, week.weekStart, week.weekEnd, "6300", cost(week.adjustments), "adjustments", "Uber Eats adjustments"),
    ...datedLines(
      "ubereats",
      week.locationId,
      week.weekStart,
      week.weekEnd,
      "6300",
      week.errorCharges == null ? 0 : cost(week.errorCharges),
      "errors",
      "Uber Eats error charges",
    ),
    ...datedLines("ubereats", week.locationId, week.weekStart, week.weekEnd, "1300", week.netPayout, "payout", "Uber Eats payout"),
  ];
}

export function laborFacts(day: LaborDayInput): BookLine[] {
  const amount = round2(day.hours * day.hourlyRate);
  if (cents(amount) === 0) return [];
  return [
    {
      locationId: day.locationId,
      date: day.date,
      accountCode: "5200",
      amount,
      source: "labor",
      sourceKey: `labor:${day.locationId}:${day.employeeId}:${day.shiftId}:${day.date}`,
      memo: "Labor",
    },
  ];
}

export type ExistingPosting = { sourceKey: string; amount: number };

/**
 * Returns only the new rows to insert. If a fact's net posted amount changed,
 * the difference is an adjusting entry. Existing rows are never removed.
 */
export function planPostings(existing: ExistingPosting[], desired: BookLine[]): BookLine[] {
  const nets = new Map<string, number>();
  for (const row of existing) {
    nets.set(row.sourceKey, (nets.get(row.sourceKey) ?? 0) + cents(row.amount));
  }
  const planned: BookLine[] = [];
  for (const line of desired) {
    const have = nets.get(line.sourceKey) ?? 0;
    const want = cents(line.amount);
    const delta = want - have;
    if (delta === 0) continue;
    if (have === 0) {
      planned.push({ ...line, amount: fromCents(want) });
      continue;
    }
    planned.push({
      ...line,
      amount: fromCents(delta),
      source: "adjustment",
      memo: `Adjustment · ${line.memo}`,
      receipt: undefined,
    });
  }
  return planned;
}

export type PnlAccount = { code: string; name: string; kind: AccountKind; amount: number };

export type PnlLocation = { locationId: LocationId; income: number; expenses: number; profit: number; contributions: number };

export type PnlStatement = {
  range: DateRange;
  scope: LocationScope;
  combined: boolean;
  income: PnlAccount[];
  contra: PnlAccount[];
  cogs: PnlAccount[];
  expenses: PnlAccount[];
  incomeTotal: number;
  expenseTotal: number;
  profit: number;
  liabilities: PnlAccount[];
  memos: PnlAccount[];
  equity: PnlAccount[];
  equityTotal: number;
  assets: PnlAccount[];
  byLocation: PnlLocation[];
};

export type PnlEntry = {
  locationId: string;
  date: string;
  accountCode: string;
  kind: AccountKind;
  name: string;
  amount: number;
};

function addAccount(map: Map<string, PnlAccount>, entry: PnlEntry) {
  const current = map.get(entry.accountCode);
  if (current) current.amount = fromCents(cents(current.amount) + cents(entry.amount));
  else map.set(entry.accountCode, { code: entry.accountCode, name: entry.name, kind: entry.kind, amount: round2(entry.amount) });
}

function profitOf(income: number, contra: number, cogs: number, expenses: number): number {
  return fromCents(cents(income) - cents(contra) - cents(cogs) - cents(expenses));
}

export function buildPnl(entries: PnlEntry[], scope: LocationScope, range: DateRange): PnlStatement {
  const ids = locationIdsForScope(scope);
  const allowed = new Set(ids);
  const scoped = entries.filter(
    (entry) => allowed.has(entry.locationId as LocationId) && inRange(entry.date, range) && ISO.test(entry.date),
  );
  const groups: Record<AccountKind, Map<string, PnlAccount>> = {
    income: new Map(),
    contra_income: new Map(),
    cogs: new Map(),
    expense: new Map(),
    liability: new Map(),
    equity: new Map(),
    asset: new Map(),
    memo: new Map(),
  };
  for (const entry of scoped) addAccount(groups[entry.kind], entry);

  const sum = (rows: PnlAccount[]) => fromCents(rows.reduce((total, row) => total + cents(row.amount), 0));
  const income = [...groups.income.values()].sort((a, b) => a.code.localeCompare(b.code));
  const contra = [...groups.contra_income.values()].sort((a, b) => a.code.localeCompare(b.code));
  const cogs = [...groups.cogs.values()].sort((a, b) => a.code.localeCompare(b.code));
  const expenses = [...groups.expense.values()].sort((a, b) => a.code.localeCompare(b.code));
  const incomeTotal = profitOf(sum(income), sum(contra), 0, 0);
  const expenseTotal = fromCents(cents(sum(cogs)) + cents(sum(expenses)));
  const byLocation = ids.map((locationId) => {
    const rows = scoped.filter((entry) => entry.locationId === locationId);
    const bucket = { income: 0, contra: 0, cogs: 0, expenses: 0, equity: 0 };
    for (const row of rows) {
      if (row.kind === "income") bucket.income += cents(row.amount);
      if (row.kind === "contra_income") bucket.contra += cents(row.amount);
      if (row.kind === "cogs") bucket.cogs += cents(row.amount);
      if (row.kind === "expense") bucket.expenses += cents(row.amount);
      if (row.kind === "equity") bucket.equity += cents(row.amount);
    }
    const incomeNet = bucket.income - bucket.contra;
    const expenseNet = bucket.cogs + bucket.expenses;
    return {
      locationId,
      income: fromCents(incomeNet),
      expenses: fromCents(expenseNet),
      profit: fromCents(incomeNet - expenseNet),
      contributions: fromCents(bucket.equity),
    };
  });

  return {
    range,
    scope,
    combined: scope === "all",
    income,
    contra,
    cogs,
    expenses,
    incomeTotal,
    expenseTotal,
    profit: fromCents(cents(incomeTotal) - cents(expenseTotal)),
    liabilities: [...groups.liability.values()].sort((a, b) => a.code.localeCompare(b.code)),
    memos: [...groups.memo.values()].sort((a, b) => a.code.localeCompare(b.code)),
    equity: [...groups.equity.values()].sort((a, b) => a.code.localeCompare(b.code)),
    equityTotal: sum([...groups.equity.values()]),
    assets: [...groups.asset.values()].sort((a, b) => a.code.localeCompare(b.code)),
    byLocation,
  };
}

export function changeRatio(current: number, previous: number): number | null {
  if (cents(previous) === 0) return null;
  return (current - previous) / Math.abs(previous);
}

export function isAccountKind(value: string): value is AccountKind {
  return (ACCOUNT_KINDS as readonly string[]).includes(value);
}
