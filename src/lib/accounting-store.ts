import { prisma } from "@/lib/db";
import { isLocationId, locationIdsForScope, type LocationId, type LocationScope } from "@/lib/location";
import {
  DEFAULT_ACCOUNTS,
  EQUITY_ACCOUNT,
  buildPnl,
  doorDashFacts,
  isPaidFrom,
  planPostings,
  squareFacts,
  uberFacts,
  withOwnerFunding,
  yearRange,
  type AccountKind,
  type BookLine,
  type DateRange,
  type PaidFrom,
  type PnlEntry,
  type PnlStatement,
} from "@/lib/accounting";
import {
  accountsAfterPreset,
  cashWageReport,
  defaultTaxLine,
  ownerContributions,
  groupByTaxLine,
  parseTaxPreset,
  payrollSummary,
  presetLine,
  tptReport,
  vendorTotals,
  type CashWageInput,
  type PayrollDay,
  type TaxMapEntry,
  type TaxPreset,
  type TptRow,
  type VendorPayment,
} from "@/lib/tax-pack";
import {
  parseMoney,
  parsePayMethod,
  payPeriodContaining,
  selectLaborLines,
  type CashWagePosting,
  type EstimatedLaborDay,
  type PayMethod,
} from "@/lib/cash-wages";
import { adBookFacts } from "@/lib/ads-store";

function money(value: { toNumber(): number } | number | null | undefined): number {
  if (value == null) return 0;
  return typeof value === "number" ? value : value.toNumber();
}

export async function getTaxPreset(): Promise<TaxPreset> {
  const row = await prisma.accountingSettings.findUnique({ where: { id: "default" } });
  return parseTaxPreset(row?.taxPreset);
}

export async function ensureChart(): Promise<void> {
  const preset = await getTaxPreset();
  for (const account of DEFAULT_ACCOUNTS) {
    await prisma.account.upsert({
      where: { code: account.code },
      update: {},
      create: { ...account, taxLine: presetLine(preset, account.code) || defaultTaxLine(account.code), taxLineCustom: false },
    });
  }
  const blanks = await prisma.account.findMany({ where: { taxLine: "", taxLineCustom: false } });
  for (const account of blanks) {
    const taxLine = presetLine(preset, account.code) || defaultTaxLine(account.code);
    if (!taxLine) continue;
    await prisma.account.update({ where: { id: account.id }, data: { taxLine } });
  }
}

export async function syncLedger(userId: string): Promise<number> {
  await ensureChart();
  const [records, channels, doorDash, uber, days, payments, accounts, existing] = await Promise.all([
    prisma.dailySalesRecord.findMany(),
    prisma.dailySales.findMany(),
    prisma.doorDashWeeklyReport.findMany(),
    prisma.uberEatsWeeklyReport.findMany(),
    prisma.employeeHoursDay.findMany({
      include: { period: { select: { locationId: true, employeeId: true, periodStart: true } } },
    }),
    prisma.cashWagePayment.findMany({ include: { worker: { select: { id: true, name: true, teamEmployeeId: true } } } }),
    prisma.account.findMany(),
    prisma.ledgerEntry.groupBy({ by: ["sourceKey"], _sum: { amount: true } }),
  ]);
  const byCode = new Map(accounts.map((account) => [account.code, account.id]));
  const desired: BookLine[] = [];

  for (const record of records) {
    if (!isLocationId(record.locationId)) continue;
    const sameDay = channels.filter((row) => row.locationId === record.locationId && row.date === record.date);
    const inStore = sameDay.find((row) => row.channel === "in_store");
    const grubhub = sameDay.find((row) => row.channel === "grubhub");
    desired.push(
      ...squareFacts({
        locationId: record.locationId,
        date: record.date,
        netSales: record.netSales,
        discounts: record.discounts,
        refunds: record.refunds,
        tips: record.tips,
        tax: record.tax,
        inStoreGross: record.inStoreGross ?? inStore?.gross ?? null,
        inStoreFees: inStore?.fees ?? 0,
        doorDashGross: record.doorDashGross,
        uberEatsGross: record.uberEatsGross,
        grubhubGross: record.grubhubGross ?? grubhub?.gross ?? null,
      }),
    );
  }

  for (const week of doorDash) {
    if (!isLocationId(week.locationId)) continue;
    desired.push(
      ...doorDashFacts({
        locationId: week.locationId,
        weekStart: week.weekStart,
        weekEnd: week.weekEnd,
        subtotal: week.subtotal,
        commission: week.commission,
        marketingFees: week.marketingFees,
        errorCharges: week.errorCharges,
        adjustments: week.adjustments,
        netPayout: week.netPayout,
      }),
    );
  }

  for (const week of uber) {
    if (!isLocationId(week.locationId)) continue;
    desired.push(
      ...uberFacts({
        locationId: week.locationId,
        weekStart: week.weekStart,
        weekEnd: week.weekEnd,
        subtotal: week.subtotal,
        tax: week.tax,
        commission: week.commission,
        marketingFees: week.marketingFees,
        promoFees: week.promoFees,
        adjustments: week.adjustments,
        errorCharges: week.errorCharges,
        netPayout: week.netPayout,
      }),
    );
  }

  const laborDays: EstimatedLaborDay[] = [];
  for (const day of days) {
    if (!isLocationId(day.period.locationId)) continue;
    laborDays.push({
      locationId: day.period.locationId,
      employeeId: day.period.employeeId,
      periodStart: day.period.periodStart,
      shiftId: day.shiftId,
      date: day.date,
      hours: money(day.hours),
      hourlyRate: money(day.hourlyRate),
    });
  }
  const cash: CashWagePosting[] = [];
  for (const payment of payments) {
    if (!isLocationId(payment.locationId)) continue;
    cash.push({
      id: payment.id,
      locationId: payment.locationId,
      workerId: payment.worker.id,
      workerName: payment.worker.name,
      teamEmployeeId: payment.worker.teamEmployeeId,
      periodStart: payment.periodStart,
      date: payment.date,
      amount: money(payment.amount),
      note: payment.note,
      paidFrom: isPaidFrom(payment.paidFrom) ? payment.paidFrom : "business",
    });
  }
  const funded = selectLaborLines(laborDays, cash);
  const proof = new Map(payments.map((payment) => [payment.id, payment]));
  for (const line of funded) {
    if (line.source !== "cash") continue;
    const payment = proof.get(line.sourceKey.slice("cashwage:".length));
    if (!payment?.receiptData || !payment.receiptMime || !payment.receiptName) continue;
    line.receipt = {
      name: payment.receiptName,
      mime: payment.receiptMime,
      data: new Uint8Array(payment.receiptData),
    };
  }
  desired.push(...funded);
  // Ad spend from Marketing → 6500 of its location. Months entered by hand are skipped.
  desired.push(...(await adBookFacts()).lines);

  const posted = existing.map((row) => ({ sourceKey: row.sourceKey, amount: money(row._sum.amount) }));
  const plan = planPostings(posted, desired);
  if (plan.length === 0) return 0;
  await prisma.ledgerEntry.createMany({
    data: plan.map((line) => ({
      locationId: line.locationId,
      accountId: byCode.get(line.accountCode) ?? "",
      date: line.date,
      amount: line.amount,
      source: line.source,
      sourceKey: line.sourceKey,
      memo: line.memo,
      vendor: line.vendor ?? null,
      paidFrom: line.paidFrom ?? "business",
      receiptName: line.receipt?.name ?? null,
      receiptMime: line.receipt?.mime ?? null,
      receiptData: line.receipt ? new Uint8Array(line.receipt.data) : null,
      createdById: userId,
    })).filter((row) => row.accountId),
  });
  return plan.length;
}

export async function loadStatement(
  scope: LocationScope,
  range: DateRange,
  lang: "es" | "en",
): Promise<PnlStatement> {
  const rows = await prisma.ledgerEntry.findMany({
    where: { date: { gte: range.start, lte: range.end } },
    include: { account: true },
  });
  const entries: PnlEntry[] = rows.map((row) => ({
    locationId: row.locationId,
    date: row.date,
    accountCode: row.account.code,
    kind: row.account.kind as AccountKind,
    name: lang === "en" ? row.account.nameEn : row.account.nameEs,
    amount: money(row.amount),
  }));
  return buildPnl(entries, scope, range);
}

export async function listAccounts() {
  return prisma.account.findMany({ orderBy: { sortOrder: "asc" } });
}

const EXPENSE_KINDS = new Set(["cogs", "expense"]);

const RECEIPT_MIME = /^image\/(jpeg|png|webp)$|^application\/pdf$/;

function validReceipt(receipt: { name: string; mime: string; data: Buffer } | null | undefined): boolean {
  if (!receipt) return true;
  return receipt.data.length <= 1_500_000 && RECEIPT_MIME.test(receipt.mime);
}

export async function addManualEntry(input: {
  userId: string;
  locationId: LocationId;
  accountCode: string;
  date: string;
  amount: number;
  vendor: string;
  note: string;
  paidFrom: PaidFrom;
  receipt?: { name: string; mime: string; data: Buffer } | null;
}): Promise<{ ok: true } | { ok: false; error: "account" | "amount" | "date" | "receipt" | "paidFrom" }> {
  if (!isPaidFrom(input.paidFrom)) return { ok: false, error: "paidFrom" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return { ok: false, error: "date" };
  if (!Number.isFinite(input.amount) || input.amount === 0 || Math.abs(input.amount) > 1_000_000) {
    return { ok: false, error: "amount" };
  }
  if (!validReceipt(input.receipt)) return { ok: false, error: "receipt" };
  await ensureChart();
  const account = await prisma.account.findUnique({ where: { code: input.accountCode } });
  if (!account || !EXPENSE_KINDS.has(account.kind)) return { ok: false, error: "account" };
  const equity = input.paidFrom === "owner" ? await prisma.account.findUnique({ where: { code: EQUITY_ACCOUNT } }) : null;
  if (input.paidFrom === "owner" && !equity) return { ok: false, error: "account" };
  const amount = Math.round(input.amount * 100) / 100;
  const sourceKey = `manual:${input.locationId}:${input.date}:${account.code}:${Date.now()}`;
  const lines = withOwnerFunding(
    {
      locationId: input.locationId,
      date: input.date,
      accountCode: account.code,
      amount,
      source: "manual",
      sourceKey,
      memo: input.note.trim() || account.nameEn,
      vendor: input.vendor.trim() || null,
      receipt: input.receipt
        ? { name: input.receipt.name, mime: input.receipt.mime, data: new Uint8Array(input.receipt.data) }
        : null,
    },
    input.paidFrom,
  );
  const ids = new Map<string, string>([[account.code, account.id]]);
  if (equity) ids.set(equity.code, equity.id);
  await prisma.ledgerEntry.createMany({
    data: lines.flatMap((line) => {
      const accountId = ids.get(line.accountCode);
      if (!accountId) return [];
      return [
        {
          locationId: line.locationId,
          accountId,
          date: line.date,
          amount: line.amount,
          source: line.source,
          sourceKey: line.sourceKey,
          memo: line.memo,
          vendor: line.vendor ?? null,
          paidFrom: line.paidFrom ?? input.paidFrom,
          receiptName: line.receipt?.name ?? null,
          receiptMime: line.receipt?.mime ?? null,
          receiptData: line.receipt ? new Uint8Array(line.receipt.data) : null,
          createdById: input.userId,
        },
      ];
    }),
  });
  return { ok: true };
}

export async function renameAccount(code: string, lang: "es" | "en", name: string): Promise<boolean> {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 80) return false;
  const account = await prisma.account.findUnique({ where: { code } });
  if (!account) return false;
  await prisma.account.update({
    where: { code },
    data: lang === "en" ? { nameEn: trimmed } : { nameEs: trimmed },
  });
  return true;
}

export async function addAccount(input: {
  code: string;
  nameEs: string;
  nameEn: string;
  kind: AccountKind;
}): Promise<boolean> {
  if (!/^\d{4}$/.test(input.code)) return false;
  if (!input.nameEs.trim() || !input.nameEn.trim()) return false;
  if (!EXPENSE_KINDS.has(input.kind) && input.kind !== "income" && input.kind !== "cogs") return false;
  const taken = await prisma.account.findUnique({ where: { code: input.code } });
  if (taken) return false;
  const last = await prisma.account.aggregate({ _max: { sortOrder: true } });
  await prisma.account.create({
    data: {
      code: input.code,
      nameEs: input.nameEs.trim(),
      nameEn: input.nameEn.trim(),
      kind: input.kind,
      system: false,
      sortOrder: (last._max.sortOrder ?? 0) + 10,
    },
  });
  return true;
}

export async function setTaxLine(code: string, taxLine: string): Promise<boolean> {
  const trimmed = taxLine.trim();
  if (!trimmed || trimmed.length > 120) return false;
  const account = await prisma.account.findUnique({ where: { code } });
  if (!account) return false;
  const preset = await getTaxPreset();
  const followsPreset = trimmed === presetLine(preset, code);
  await prisma.account.update({ where: { code }, data: { taxLine: trimmed, taxLineCustom: !followsPreset } });
  return true;
}

export async function setTaxPreset(preset: TaxPreset): Promise<void> {
  const accounts = await prisma.account.findMany();
  const next = accountsAfterPreset(
    accounts.map((account) => ({ code: account.code, taxLine: account.taxLine, custom: account.taxLineCustom })),
    preset,
  );
  for (const account of next) {
    const current = accounts.find((row) => row.code === account.code);
    if (!current || current.taxLine === account.taxLine) continue;
    await prisma.account.update({ where: { code: account.code }, data: { taxLine: account.taxLine, taxLineCustom: false } });
  }
  await prisma.accountingSettings.upsert({
    where: { id: "default" },
    update: { taxPreset: preset },
    create: { id: "default", taxPreset: preset },
  });
}

export async function ensurePayrollWorkers(): Promise<void> {
  const periods = await prisma.employeeHoursPeriod.findMany({
    select: { employeeId: true, employeeName: true, periodStart: true },
    orderBy: { periodStart: "desc" },
  });
  const latest = new Map<string, string>();
  for (const row of periods) {
    if (!latest.has(row.employeeId)) latest.set(row.employeeId, row.employeeName);
  }
  for (const [teamEmployeeId, name] of latest) {
    const existing = await prisma.payrollWorker.findUnique({ where: { teamEmployeeId } });
    if (!existing) {
      await prisma.payrollWorker.create({ data: { teamEmployeeId, name, payMethod: "payroll" } });
      continue;
    }
    if (existing.name !== name) {
      await prisma.payrollWorker.update({ where: { id: existing.id }, data: { name } });
    }
  }
}

export async function listPayrollWorkers() {
  await ensurePayrollWorkers();
  return prisma.payrollWorker.findMany({ orderBy: [{ name: "asc" }, { id: "asc" }] });
}

export async function setPayMethod(workerId: string, payMethod: string): Promise<boolean> {
  const method = parsePayMethod(payMethod);
  if (!method) return false;
  const worker = await prisma.payrollWorker.findUnique({ where: { id: workerId } });
  if (!worker) return false;
  if (worker.payMethod === method) return true;
  await prisma.payrollWorker.update({ where: { id: workerId }, data: { payMethod: method } });
  return true;
}

export async function addPayrollWorker(name: string): Promise<boolean> {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 80) return false;
  await prisma.payrollWorker.create({ data: { name: trimmed, payMethod: "cash" } });
  return true;
}

export async function recordCashWage(input: {
  userId: string;
  workerId: string;
  locationId: LocationId;
  date: string;
  periodDate: string;
  amount: number;
  note: string;
  paidFrom: PaidFrom;
  receipt?: { name: string; mime: string; data: Buffer } | null;
  adjustsPaymentId?: string | null;
}): Promise<{ ok: true } | { ok: false; error: "worker" | "date" | "period" | "amount" | "note" | "paidFrom" | "receipt" }> {
  const worker = await prisma.payrollWorker.findUnique({ where: { id: input.workerId } });
  if (!worker) return { ok: false, error: "worker" };
  if (!payPeriodContaining(input.date)) return { ok: false, error: "date" };
  const period = payPeriodContaining(input.periodDate);
  if (!period) return { ok: false, error: "period" };
  const amount = parseMoney(String(input.amount));
  if (amount == null) return { ok: false, error: "amount" };
  const note = input.note.trim();
  if (note.length > 240) return { ok: false, error: "note" };
  if (!isPaidFrom(input.paidFrom)) return { ok: false, error: "paidFrom" };
  if (!validReceipt(input.receipt)) return { ok: false, error: "receipt" };
  const hours = worker.teamEmployeeId
    ? await prisma.employeeHoursPeriod.findUnique({
        where: {
          locationId_periodStart_employeeId: {
            locationId: input.locationId,
            periodStart: period.periodStart,
            employeeId: worker.teamEmployeeId,
          },
        },
        select: { id: true },
      })
    : null;
  await prisma.cashWagePayment.create({
    data: {
      workerId: worker.id,
      locationId: input.locationId,
      date: input.date,
      periodStart: period.periodStart,
      periodEnd: period.periodEnd,
      amount,
      note,
      paidFrom: input.paidFrom,
      receiptName: input.receipt?.name ?? null,
      receiptMime: input.receipt?.mime ?? null,
      receiptData: input.receipt ? new Uint8Array(input.receipt.data) : null,
      hoursPeriodId: hours?.id ?? null,
      adjustsPaymentId: input.adjustsPaymentId || null,
      createdById: input.userId,
    },
  });
  await syncLedger(input.userId);
  return { ok: true };
}

export type PayrollPaymentRow = {
  id: string;
  workerId: string;
  workerName: string;
  payMethod: PayMethod;
  locationId: LocationId;
  date: string;
  periodStart: string;
  periodEnd: string;
  amount: number;
  note: string;
  hours: number | null;
  estimatedPay: number | null;
  paidFrom: PaidFrom;
  receiptId: string | null;
  createdAt: string;
};

export async function listCashWages(scope: LocationScope): Promise<PayrollPaymentRow[]> {
  const ids = locationIdsForScope(scope);
  const rows = await prisma.cashWagePayment.findMany({
    where: { locationId: { in: ids } },
    include: {
      worker: true,
      hoursPeriod: { select: { totalHours: true, grossPayEstimate: true } },
    },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
  });
  const proofs = await prisma.ledgerEntry.findMany({
    where: {
      sourceKey: { in: rows.map((row) => `cashwage:${row.id}`) },
      receiptName: { not: null },
    },
    select: { id: true, sourceKey: true },
  });
  const proofId = new Map(proofs.map((row) => [row.sourceKey, row.id]));
  return rows.flatMap((row) => {
    if (!isLocationId(row.locationId)) return [];
    const method = parsePayMethod(row.worker.payMethod) ?? "payroll";
    return [
      {
        id: row.id,
        workerId: row.workerId,
        workerName: row.worker.name,
        payMethod: method,
        locationId: row.locationId,
        date: row.date,
        periodStart: row.periodStart,
        periodEnd: row.periodEnd,
        amount: money(row.amount),
        note: row.note,
        hours: row.hoursPeriod ? money(row.hoursPeriod.totalHours) : null,
        estimatedPay: row.hoursPeriod ? money(row.hoursPeriod.grossPayEstimate) : null,
        paidFrom: isPaidFrom(row.paidFrom) ? row.paidFrom : "business",
        receiptId: proofId.get(`cashwage:${row.id}`) ?? null,
        createdAt: row.createdAt.toISOString(),
      },
    ];
  });
}

export async function loadTaxInputs(year: number) {
  const range = yearRange(year);
  const [accounts, entries, days, settings, payments] = await Promise.all([
    prisma.account.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.ledgerEntry.findMany({
      where: { date: { gte: range.start, lte: range.end } },
      include: { account: true },
    }),
    prisma.employeeHoursDay.findMany({
      where: { date: { gte: range.start, lte: range.end } },
      include: { period: { select: { locationId: true, employeeId: true, employeeName: true } } },
    }),
    prisma.accountingSettings.findUnique({ where: { id: "default" } }),
    prisma.cashWagePayment.findMany({
      where: { date: { gte: range.start, lte: range.end } },
      include: {
        worker: true,
        hoursPeriod: { select: { totalHours: true, grossPayEstimate: true } },
      },
      orderBy: { date: "asc" },
    }),
  ]);
  const cashWages: CashWageDetail[] = payments.flatMap((row) => {
    if (!isLocationId(row.locationId)) return [];
    return [
      {
        workerId: row.workerId,
        workerName: row.worker.name,
        locationId: row.locationId,
        date: row.date,
        amount: money(row.amount),
        periodStart: row.periodStart,
        periodEnd: row.periodEnd,
        hours: row.hoursPeriod ? money(row.hoursPeriod.totalHours) : null,
        estimatedPay: row.hoursPeriod ? money(row.hoursPeriod.grossPayEstimate) : null,
        note: row.note,
        paidFrom: isPaidFrom(row.paidFrom) ? row.paidFrom : "business",
      },
    ];
  });
  return { range, accounts, entries, days, preset: parseTaxPreset(settings?.taxPreset), cashWages };
}

export type CashWageDetail = CashWageInput & {
  periodStart: string;
  periodEnd: string;
  hours: number | null;
  estimatedPay: number | null;
  note: string;
  paidFrom: PaidFrom;
};

export function taxViews(
  scope: LocationScope,
  year: number,
  lang: "es" | "en",
  loaded: Awaited<ReturnType<typeof loadTaxInputs>>,
) {
  const entries: TaxMapEntry[] = loaded.entries.map((row) => ({
    locationId: row.locationId,
    date: row.date,
    accountCode: row.account.code,
    taxLine: row.account.taxLine,
    kind: row.account.kind as AccountKind,
    amount: money(row.amount),
  }));
  const tptRows: TptRow[] = loaded.entries.flatMap((row) => {
    if (row.account.code !== "2200" || !isLocationId(row.locationId)) return [];
    if (row.source !== "square" && row.source !== "ubereats") return [];
    return [{ locationId: row.locationId, date: row.date, source: row.source, amount: money(row.amount) }];
  });
  const payrollDays: PayrollDay[] = loaded.days.flatMap((day) => {
    if (!isLocationId(day.period.locationId)) return [];
    return [
      {
        locationId: day.period.locationId,
        employeeId: day.period.employeeId,
        employeeName: day.period.employeeName,
        date: day.date,
        hours: money(day.hours),
        hourlyRate: money(day.hourlyRate),
      },
    ];
  });
  const payments: VendorPayment[] = loaded.entries.map((row) => ({
    locationId: row.locationId,
    date: row.date,
    vendor: row.vendor ?? "",
    amount: money(row.amount),
    kind: row.account.kind as AccountKind,
  }));
  const pnlEntries: PnlEntry[] = loaded.entries.map((row) => ({
    locationId: row.locationId,
    date: row.date,
    accountCode: row.account.code,
    kind: row.account.kind as AccountKind,
    name: lang === "en" ? row.account.nameEn : row.account.nameEs,
    amount: money(row.amount),
  }));
  return {
    pnl: buildPnl(pnlEntries, scope, loaded.range),
    groups: groupByTaxLine(entries, scope, loaded.range),
    tpt: tptReport(tptRows, scope, year),
    payroll: payrollSummary(payrollDays, scope, year),
    vendors: vendorTotals(payments, scope, year),
    cash: cashWageReport(loaded.cashWages, scope, year),
    contributions: ownerContributions(
      loaded.entries
        .filter((row) => row.account.code === EQUITY_ACCOUNT)
        .map((row) => ({ locationId: row.locationId, date: row.date, amount: money(row.amount) })),
      scope,
      year,
    ),
    cashLines: loaded.cashWages.filter((row) => locationIdsForScope(scope).includes(row.locationId as LocationId)),
    receipts: loaded.entries
      .filter((row) => row.receiptName && locationIdsForScope(scope).includes(row.locationId as LocationId))
      .map((row) => ({
        id: row.id,
        date: row.date,
        locationId: row.locationId,
        vendor: row.vendor ?? "",
        name: row.receiptName ?? "receipt",
        amount: money(row.amount),
      })),
  };
}

export async function receiptsForYear(scope: LocationScope, year: number) {
  const range = yearRange(year);
  const ids = locationIdsForScope(scope);
  return prisma.ledgerEntry.findMany({
    where: {
      locationId: { in: ids },
      date: { gte: range.start, lte: range.end },
      receiptData: { not: null },
    },
    select: { id: true, date: true, locationId: true, vendor: true, receiptName: true, receiptMime: true, receiptData: true },
  });
}

export async function readReceipt(id: string): Promise<{ mime: string; name: string; data: Buffer } | null> {
  const row = await prisma.ledgerEntry.findUnique({
    where: { id },
    select: { receiptMime: true, receiptName: true, receiptData: true },
  });
  if (!row?.receiptData || !row.receiptMime) return null;
  return { mime: row.receiptMime, name: row.receiptName ?? "receipt", data: Buffer.from(row.receiptData) };
}
