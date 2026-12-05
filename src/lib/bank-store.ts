import { prisma } from "@/lib/db";
import { isLocationId, locationIdsForScope, type LocationId, type LocationScope } from "@/lib/location";
import { CHECKING_ACCOUNT, planPostings, type BookLine } from "@/lib/accounting";
import { ensureChart } from "@/lib/accounting-store";
import {
  assignFingerprints,
  BUILTIN_BANK_RULES,
  importStatus,
  matchBankLines,
  parseBankCsv,
  payoutGap,
  payoutLedgerLine,
  reconcileMonth,
  suggestCategory,
  unseenDrafts,
  type ColumnMap,
  type MatchCandidate,
} from "@/lib/bank";
import { listSquarePayouts, mapPayout, missingSquarePayoutEnv, squareLocationConfig, type SquareEnv } from "@/lib/square-payouts";

function money(value: { toNumber(): number } | number): number {
  return typeof value === "number" ? value : value.toNumber();
}

export async function columnMap(): Promise<ColumnMap> {
  const row = await prisma.bankColumnMap.findUnique({ where: { id: "default" } });
  return {
    date: row?.date || "Date",
    description: row?.description || "Description",
    amount: row?.amount || "Amount",
    debit: row?.debit ?? "",
    credit: row?.credit ?? "",
  };
}

export async function saveColumnMap(input: ColumnMap): Promise<void> {
  await prisma.bankColumnMap.upsert({
    where: { id: "default" },
    update: input,
    create: { id: "default", ...input },
  });
}

export async function syncSquarePayouts(userId: string, env: SquareEnv = process.env, fetchImpl: typeof fetch = fetch) {
  const configs = squareLocationConfig(env);
  if (configs.length === 0) return { connected: false as const, missing: missingSquarePayoutEnv(env), upserted: 0 };
  await ensureChart();
  let upserted = 0;
  for (const config of configs) {
    const page = await listSquarePayouts(config.token, config.squareLocationId, fetchImpl);
    for (const dto of page) {
      const fact = mapPayout(dto, config.locationId);
      if (!fact) continue;
      await prisma.squarePayout.upsert({
        where: { squarePayoutId: fact.squarePayoutId },
        update: {
          status: fact.status,
          arrivalDate: fact.arrivalDate,
          amount: fact.amount,
          destinationType: fact.destinationType,
          payoutType: fact.payoutType,
          endToEndId: fact.endToEndId,
          syncedAt: new Date(),
        },
        create: { ...fact, createdById: userId },
      });
      upserted += 1;
    }
  }
  await postPayoutLedger(userId);
  return { connected: true as const, missing: [] as string[], upserted };
}

async function postPayoutLedger(userId: string): Promise<void> {
  const [payouts, accounts, existing] = await Promise.all([
    prisma.squarePayout.findMany(),
    prisma.account.findMany(),
    prisma.ledgerEntry.groupBy({ by: ["sourceKey"], where: { sourceKey: { startsWith: "square-payout:" } }, _sum: { amount: true } }),
  ]);
  const byCode = new Map(accounts.map((account) => [account.code, account.id]));
  const desired: BookLine[] = [];
  for (const payout of payouts) {
    if (!isLocationId(payout.locationId)) continue;
    desired.push(
      ...payoutLedgerLine({
        locationId: payout.locationId,
        squarePayoutId: payout.squarePayoutId,
        arrivalDate: payout.arrivalDate,
        amount: money(payout.amount),
        status: payout.status,
        destinationType: payout.destinationType,
      }),
    );
  }
  const plan = planPostings(
    existing.map((row) => ({ sourceKey: row.sourceKey, amount: money(row._sum.amount ?? 0) })),
    desired,
  );
  if (plan.length === 0) return;
  await prisma.ledgerEntry.createMany({
    data: plan.flatMap((line) => {
      const accountId = byCode.get(line.accountCode);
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
          paidFrom: "business" as const,
          createdById: userId,
        },
      ];
    }),
  });
}

export async function importCheckingCsv(input: {
  userId: string;
  locationId: LocationId;
  month: string;
  filename: string;
  text: string;
}): Promise<{ ok: true; added: number; skipped: number } | { ok: false; error: "columns" | "month" | "empty" }> {
  if (!/^\d{4}-\d{2}$/.test(input.month)) return { ok: false, error: "month" };
  const columns = await columnMap();
  const parsed = parseBankCsv(input.text, columns);
  if (parsed.errors.length > 0) return { ok: false, error: "columns" };
  if (parsed.rows.length === 0) return { ok: false, error: "empty" };
  const existing = await prisma.bankTransaction.findMany({
    where: { locationId: input.locationId },
    select: { fingerprint: true },
  });
  const drafted = assignFingerprints(parsed.rows);
  const fresh = unseenDrafts(drafted, new Set(existing.map((row) => row.fingerprint)));
  const rules = await activeRules();
  const located = fresh.map((row) => {
    const suggestion = suggestCategory(row.description, rules, input.locationId);
    return { ...row, locationId: suggestion.locationId, accountCode: suggestion.accountCode };
  });
  const matches = await suggestMatches(located);
  const matchByPrint = new Map(matches.map((match) => [match.fingerprint, match.candidate]));
  const batch = await prisma.bankImport.create({
    data: {
      locationId: input.locationId,
      month: input.month,
      filename: input.filename.slice(0, 120),
      added: fresh.length,
      skipped: drafted.length - fresh.length,
      createdById: input.userId,
    },
  });
  if (fresh.length > 0) {
    await prisma.bankTransaction.createMany({
      skipDuplicates: true,
      data: located.map((row) => {
        const match = matchByPrint.get(row.fingerprint);
        return {
          importId: batch.id,
          locationId: row.locationId,
          fingerprint: row.fingerprint,
          date: row.date,
          description: row.description.slice(0, 240),
          amount: row.amount,
          suggestedAccountCode: match?.kind === "payout" ? CHECKING_ACCOUNT : row.accountCode,
          accountCode: "",
          status: "pending",
          matchedPayoutId: match?.kind === "payout" ? match.id : "",
          matchedLedgerKey: match?.kind === "expense" ? match.id : "",
          createdById: input.userId,
        };
      }),
    });
  }
  return { ok: true, added: fresh.length, skipped: drafted.length - fresh.length };
}

async function activeRules() {
  const saved = await prisma.bankRule.findMany({ where: { active: true }, orderBy: { createdAt: "desc" } });
  return [
    ...saved.map((rule) => ({
      keyword: rule.keyword,
      accountCode: rule.accountCode,
      locationId: (rule.locationId === "glendale" || rule.locationId === "avondale" ? rule.locationId : "") as LocationId | "",
    })),
    ...BUILTIN_BANK_RULES,
  ];
}

async function suggestMatches(rows: { fingerprint: string; locationId: LocationId; date: string; amount: number }[]) {
  const [payouts, entries] = await Promise.all([
    prisma.squarePayout.findMany({ where: { status: "PAID", destinationType: "BANK_ACCOUNT" } }),
    prisma.ledgerEntry.findMany({
      where: { source: { in: ["manual", "cash"] } },
      include: { account: true },
    }),
  ]);
  const used = await prisma.bankTransaction.findMany({
    where: { OR: [{ matchedPayoutId: { not: "" } }, { matchedLedgerKey: { not: "" } }] },
    select: { matchedPayoutId: true, matchedLedgerKey: true },
  });
  const taken = new Set<string>();
  for (const row of used) {
    if (row.matchedPayoutId) taken.add(`payout:${row.matchedPayoutId}`);
    if (row.matchedLedgerKey) taken.add(`expense:${row.matchedLedgerKey}`);
  }
  const candidates: MatchCandidate[] = [
    ...payouts.flatMap((payout) => {
      if (!isLocationId(payout.locationId)) return [];
      return [
        {
          id: payout.squarePayoutId,
          locationId: payout.locationId,
          date: payout.arrivalDate,
          amount: money(payout.amount),
          kind: "payout" as const,
          label: "Square payout",
        },
      ];
    }),
    ...entries.flatMap((entry) => {
      if (!isLocationId(entry.locationId)) return [];
      if (entry.account.kind !== "expense" && entry.account.kind !== "cogs") return [];
      return [
        {
          id: entry.sourceKey,
          locationId: entry.locationId,
          date: entry.date,
          amount: Math.abs(money(entry.amount)),
          kind: "expense" as const,
          label: entry.vendor || entry.memo || entry.account.code,
        },
      ];
    }),
  ].filter((candidate) => !taken.has(`${candidate.kind}:${candidate.id}`));
  return matchBankLines(rows, candidates);
}

export async function confirmBankTransaction(input: {
  userId: string;
  id: string;
  accountCode: string;
  locationId: LocationId;
}): Promise<{ ok: true } | { ok: false; error: "missing" | "account" }> {
  const txn = await prisma.bankTransaction.findUnique({ where: { id: input.id } });
  if (!txn || txn.status !== "pending") return { ok: false, error: "missing" };
  await ensureChart();
  const matched = Boolean(txn.matchedPayoutId || txn.matchedLedgerKey);
  if (!matched) {
    const account = await prisma.account.findUnique({ where: { code: input.accountCode } });
    if (!account) return { ok: false, error: "account" };
    const amount = money(txn.amount);
    const lineAmount = account.kind === "expense" || account.kind === "cogs" ? Math.abs(amount) : amount;
    await prisma.ledgerEntry.create({
      data: {
        locationId: input.locationId,
        accountId: account.id,
        date: txn.date,
        amount: lineAmount,
        source: "manual",
        sourceKey: `bank:${txn.id}`,
        memo: txn.description,
        vendor: txn.description.slice(0, 80),
        paidFrom: "business",
        createdById: input.userId,
      },
    });
  }
  await prisma.bankTransaction.update({
    where: { id: txn.id },
    data: {
      status: matched ? "matched" : "confirmed",
      locationId: input.locationId,
      accountCode: matched ? txn.suggestedAccountCode || input.accountCode : input.accountCode,
    },
  });
  return { ok: true };
}

export async function addBankRule(input: { userId: string; keyword: string; accountCode: string; locationId: string }): Promise<boolean> {
  const keyword = input.keyword.trim().toLowerCase();
  if (!keyword || keyword.length > 60) return false;
  const account = await prisma.account.findUnique({ where: { code: input.accountCode } });
  if (!account) return false;
  await prisma.bankRule.create({
    data: {
      keyword,
      accountCode: account.code,
      locationId: input.locationId === "glendale" || input.locationId === "avondale" ? input.locationId : "",
      createdById: input.userId,
    },
  });
  return true;
}

export async function saveStatementBalance(input: {
  userId: string;
  locationId: LocationId;
  month: string;
  starting: number;
  ending: number | null;
}): Promise<boolean> {
  if (!/^\d{4}-\d{2}$/.test(input.month) || !Number.isFinite(input.starting)) return false;
  if (input.ending != null && !Number.isFinite(input.ending)) return false;
  await prisma.bankBalanceSnapshot.create({
    data: {
      locationId: input.locationId,
      month: input.month,
      startingBalance: input.starting,
      endingBalance: input.ending,
      createdById: input.userId,
    },
  });
  return true;
}

export async function loadBankPage(scope: LocationScope, month: string) {
  await ensureChart();
  const ids = locationIdsForScope(scope);
  const year = month.slice(0, 4);
  const months = Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, "0")}`);
  const range = { start: `${month}-01`, end: `${month}-31` };
  const [txns, payouts, sales, channels, balances, rules, columns, pending] = await Promise.all([
    prisma.bankTransaction.findMany({ where: { locationId: { in: ids } }, orderBy: { date: "desc" } }),
    prisma.squarePayout.findMany({ where: { locationId: { in: ids } }, orderBy: { arrivalDate: "desc" } }),
    prisma.dailySalesRecord.findMany({ where: { locationId: { in: ids }, date: { gte: range.start, lte: range.end } } }),
    prisma.dailySales.findMany({ where: { locationId: { in: ids }, date: { gte: range.start, lte: range.end }, channel: "in_store" } }),
    prisma.bankBalanceSnapshot.findMany({ where: { locationId: { in: ids }, month }, orderBy: { createdAt: "desc" } }),
    prisma.bankRule.findMany({ where: { active: true }, orderBy: { createdAt: "desc" } }),
    columnMap(),
    prisma.bankTransaction.findMany({ where: { locationId: { in: ids }, status: "pending" }, orderBy: { date: "asc" }, take: 40 }),
  ]);
  const fees = new Map<string, number>();
  for (const row of channels) fees.set(`${row.locationId}|${row.date}`, (fees.get(`${row.locationId}|${row.date}`) ?? 0) + row.fees);
  const gap = payoutGap(
    payouts.map((row) => ({
      locationId: row.locationId as LocationId,
      arrivalDate: row.arrivalDate,
      amount: money(row.amount),
      status: row.status,
      destinationType: row.destinationType,
    })),
    sales.flatMap((row) => {
      if (!isLocationId(row.locationId)) return [];
      return [
        {
          locationId: row.locationId,
          date: row.date,
          netSales: row.netSales,
          tips: row.tips,
          tax: row.tax ?? 0,
          cardFees: fees.get(`${row.locationId}|${row.date}`) ?? 0,
        },
      ];
    }),
    ids,
    range,
  );
  const status = ids.map((locationId) => ({
    locationId,
    months: importStatus(
      months,
      txns.flatMap((row) => (isLocationId(row.locationId) ? [{ locationId: row.locationId, date: row.date, status: row.status }] : [])),
      locationId,
    ),
  }));
  const recon = ids.map((locationId) => {
    const latest = balances.find((row) => row.locationId === locationId);
    const lines = txns.filter((row) => row.locationId === locationId && row.date.startsWith(month));
    return {
      locationId,
      ...reconcileMonth({
        starting: latest ? money(latest.startingBalance) : 0,
        statementEnding: latest?.endingBalance == null ? null : money(latest.endingBalance),
        lines: lines.map((row) => ({ amount: money(row.amount), included: row.status !== "pending" })),
      }),
    };
  });
  return {
    columns,
    rules,
    gap,
    status,
    recon,
    payouts: payouts.slice(0, 12).map((row) => ({
      id: row.squarePayoutId,
      locationId: row.locationId,
      arrivalDate: row.arrivalDate,
      amount: money(row.amount),
      status: row.status,
      destinationType: row.destinationType,
    })),
    pending: pending.map((row) => ({
      id: row.id,
      locationId: row.locationId,
      date: row.date,
      description: row.description,
      amount: money(row.amount),
      suggestedAccountCode: row.suggestedAccountCode,
      matchedPayoutId: row.matchedPayoutId,
      matchedLedgerKey: row.matchedLedgerKey,
    })),
    missing: missingSquarePayoutEnv(),
  };
}
