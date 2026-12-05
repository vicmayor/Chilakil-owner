import { prisma } from "@/lib/db";
import type { LocationId } from "@/lib/location";
import { isLocationId } from "@/lib/location";
import {
  DEFAULT_ACCOUNTS,
  buildPnl,
  doorDashFacts,
  laborFacts,
  planPostings,
  squareFacts,
  uberFacts,
  type AccountKind,
  type BookLine,
  type DateRange,
  type PnlEntry,
  type PnlStatement,
} from "@/lib/accounting";
import type { LocationScope } from "@/lib/location";

function money(value: { toNumber(): number } | number | null | undefined): number {
  if (value == null) return 0;
  return typeof value === "number" ? value : value.toNumber();
}

export async function ensureChart(): Promise<void> {
  for (const account of DEFAULT_ACCOUNTS) {
    await prisma.account.upsert({
      where: { code: account.code },
      update: {},
      create: account,
    });
  }
}

export async function syncLedger(userId: string): Promise<number> {
  await ensureChart();
  const [records, channels, doorDash, uber, days, accounts, existing] = await Promise.all([
    prisma.dailySalesRecord.findMany(),
    prisma.dailySales.findMany(),
    prisma.doorDashWeeklyReport.findMany(),
    prisma.uberEatsWeeklyReport.findMany(),
    prisma.employeeHoursDay.findMany({ include: { period: { select: { locationId: true, employeeId: true } } } }),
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

  for (const day of days) {
    if (!isLocationId(day.period.locationId)) continue;
    desired.push(
      ...laborFacts({
        locationId: day.period.locationId,
        employeeId: day.period.employeeId,
        shiftId: day.shiftId,
        date: day.date,
        hours: money(day.hours),
        hourlyRate: money(day.hourlyRate),
      }),
    );
  }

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

export async function addManualEntry(input: {
  userId: string;
  locationId: LocationId;
  accountCode: string;
  date: string;
  amount: number;
  vendor: string;
  note: string;
  receipt?: { name: string; mime: string; data: Buffer } | null;
}): Promise<{ ok: true } | { ok: false; error: "account" | "amount" | "date" | "receipt" }> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return { ok: false, error: "date" };
  if (!Number.isFinite(input.amount) || input.amount === 0 || Math.abs(input.amount) > 1_000_000) {
    return { ok: false, error: "amount" };
  }
  if (input.receipt && (input.receipt.data.length > 1_500_000 || !/^image\/(jpeg|png|webp)$|^application\/pdf$/.test(input.receipt.mime))) {
    return { ok: false, error: "receipt" };
  }
  const account = await prisma.account.findUnique({ where: { code: input.accountCode } });
  if (!account || !EXPENSE_KINDS.has(account.kind)) return { ok: false, error: "account" };
  await prisma.ledgerEntry.create({
    data: {
      locationId: input.locationId,
      accountId: account.id,
      date: input.date,
      amount: Math.round(input.amount * 100) / 100,
      source: "manual",
      sourceKey: `manual:${input.locationId}:${input.date}:${account.code}:${Date.now()}`,
      memo: input.note.trim() || null,
      vendor: input.vendor.trim() || null,
      receiptName: input.receipt?.name ?? null,
      receiptMime: input.receipt?.mime ?? null,
      receiptData: input.receipt ? new Uint8Array(input.receipt.data) : null,
      createdById: input.userId,
    },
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

export async function readReceipt(id: string): Promise<{ mime: string; name: string; data: Buffer } | null> {
  const row = await prisma.ledgerEntry.findUnique({
    where: { id },
    select: { receiptMime: true, receiptName: true, receiptData: true },
  });
  if (!row?.receiptData || !row.receiptMime) return null;
  return { mime: row.receiptMime, name: row.receiptName ?? "receipt", data: Buffer.from(row.receiptData) };
}
