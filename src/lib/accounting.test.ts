import test from "node:test";
import assert from "node:assert/strict";
import { readXlsx } from "./xlsx-lite";
import {
  buildPnl,
  changeRatio,
  doorDashFacts,
  laborFacts,
  monthRange,
  parsePeriod,
  periodRange,
  planPostings,
  quarterRange,
  shiftAnchor,
  splitCents,
  squareFacts,
  uberFacts,
  yearRange,
  type PnlEntry,
} from "./accounting";
import { pnlToPdf, pnlToXlsx, type ExportStatement } from "./accounting-export";

const square = {
  locationId: "glendale" as const,
  date: "2026-12-04",
  netSales: 100,
  discounts: 5,
  refunds: 2,
  tips: 8,
  tax: 7,
  inStoreGross: 100,
  inStoreFees: 3,
  doorDashGross: 50,
  uberEatsGross: 40,
  grubhubGross: 10,
};

test("tips and sales tax are excluded from income, and card fees are an expense", () => {
  const facts = squareFacts(square);
  const byCode = Object.fromEntries(facts.map((line) => [line.sourceKey.split(":").pop(), line]));
  assert.equal(byCode.sales.accountCode, "4100");
  assert.equal(byCode.sales.amount, 110);
  assert.equal(byCode.tips.accountCode, "2100");
  assert.equal(byCode.tax.accountCode, "2200");
  assert.equal(byCode.fees.accountCode, "6310");
  const pnl = buildPnl(asEntries(facts), "glendale", monthRange(2026, 12));
  assert.equal(pnl.incomeTotal, 103);
  assert.equal(pnl.expenseTotal, 3);
  assert.equal(pnl.profit, 100);
  assert.equal(pnl.liabilities.reduce((sum, row) => sum + row.amount, 0), 15);
  assert.equal(pnl.liabilities.some((row) => row.kind === "income"), false);
});

test("a day without a channel split rebuilds sales from net, discounts, and refunds", () => {
  const facts = squareFacts({
    ...square,
    inStoreGross: null,
    doorDashGross: null,
    uberEatsGross: null,
    grubhubGross: null,
    netSales: 80,
    discounts: 15,
    refunds: 5,
    tips: 9,
    tax: 4,
    inStoreFees: 0,
  });
  const sales = facts.find((line) => line.accountCode === "4100");
  assert.equal(sales?.amount, 100);
  const pnl = buildPnl(asEntries(facts), "glendale", monthRange(2026, 12));
  assert.equal(pnl.profit, 80);
  assert.equal(pnl.liabilities.map((row) => row.amount).sort((a, b) => a - b).join(","), "4,9");
});

test("Glendale and Avondale stay separate unless Todos is selected", () => {
  const glendale = squareFacts(square);
  const avondale = squareFacts({ ...square, locationId: "avondale", inStoreGross: 20, grubhubGross: 0, inStoreFees: 1, discounts: 0, refunds: 0, tips: 0, tax: 0 });
  const entries = asEntries([...glendale, ...avondale]);
  const one = buildPnl(entries, "glendale", monthRange(2026, 12));
  assert.equal(one.combined, false);
  assert.equal(one.byLocation.length, 1);
  assert.equal(one.byLocation[0].locationId, "glendale");
  assert.equal(one.profit, 100);
  const all = buildPnl(entries, "all", monthRange(2026, 12));
  assert.equal(all.combined, true);
  assert.deepEqual(all.byLocation.map((row) => row.locationId), ["glendale", "avondale"]);
  assert.equal(all.profit, one.profit + buildPnl(entries, "avondale", monthRange(2026, 12)).profit);
  assert.notEqual(all.profit, one.profit);
});

test("period boundaries follow the Phoenix civil calendar", () => {
  const december = monthRange(2026, 12);
  assert.deepEqual(december, { start: "2026-12-01", end: "2026-12-31" });
  assert.deepEqual(quarterRange(2026, 4), { start: "2026-10-01", end: "2026-12-31" });
  assert.deepEqual(yearRange(2026), { start: "2026-01-01", end: "2026-12-31" });
  assert.equal(monthRange(2024, 2).end, "2024-02-29");
  const today = "2026-12-04";
  assert.deepEqual(periodRange(parsePeriod("month", undefined, today)), december);
  assert.equal(periodRange(parsePeriod("quarter", "2026-Q1", today)).start, "2026-01-01");
  assert.equal(periodRange(parsePeriod("year", "2025", today)).end, "2025-12-31");
  const next = shiftAnchor(parsePeriod("month", "2026-12", today), 1);
  assert.equal(periodRange(next).start, "2027-01-01");
  const back = shiftAnchor(parsePeriod("quarter", "2026-Q1", today), -1);
  assert.equal(periodRange(back).start, "2025-10-01");

  const week = doorDashFacts({
    locationId: "glendale",
    weekStart: "2026-11-30",
    weekEnd: "2026-12-06",
    subtotal: 70,
    commission: 21,
    marketingFees: 0,
    errorCharges: 0,
    adjustments: 0,
    netPayout: 49,
  });
  const decemberPnl = buildPnl(asEntries(week), "glendale", december);
  const novemberPnl = buildPnl(asEntries(week), "glendale", monthRange(2026, 11));
  assert.equal(decemberPnl.incomeTotal + novemberPnl.incomeTotal, 70);
  assert.equal(decemberPnl.incomeTotal, 60);
  assert.equal(novemberPnl.incomeTotal, 10);
  assert.equal(decemberPnl.memos[0].amount + novemberPnl.memos[0].amount, 49);
  assert.equal(decemberPnl.profit, 60 - 18);
  assert.equal(decemberPnl.profit + novemberPnl.profit, 70 - 21);
});

test("Uber tax is a liability and signed deductions become commission expense", () => {
  const lines = uberFacts({
    locationId: "avondale",
    weekStart: "2026-12-01",
    weekEnd: "2026-12-01",
    subtotal: 100,
    tax: 8,
    commission: -30,
    marketingFees: -5,
    promoFees: -2,
    adjustments: 4,
    errorCharges: null,
    netPayout: 67,
  });
  const pnl = buildPnl(asEntries(lines), "avondale", monthRange(2026, 12));
  assert.equal(pnl.incomeTotal, 100);
  assert.equal(pnl.expenseTotal, 33);
  assert.equal(pnl.profit, 67);
  assert.equal(pnl.liabilities[0].amount, 8);
  assert.equal(pnl.memos[0].amount, 67);
  assert.notEqual(pnl.profit, pnl.profit + pnl.liabilities[0].amount);
});

test("labor uses the Phoenix day and an open shift with zero hours posts nothing", () => {
  const worked = laborFacts({
    locationId: "glendale",
    employeeId: "rosa",
    shiftId: "s1",
    date: "2026-12-01",
    hours: 2,
    hourlyRate: 15.5,
  });
  const open = laborFacts({
    locationId: "glendale",
    employeeId: "rosa",
    shiftId: "s2",
    date: "2026-12-01",
    hours: 0,
    hourlyRate: 15.5,
  });
  assert.equal(open.length, 0);
  assert.equal(worked[0].amount, 31);
  const pnl = buildPnl(asEntries(worked), "glendale", monthRange(2026, 11));
  assert.equal(pnl.profit, 0);
  assert.equal(buildPnl(asEntries(worked), "glendale", monthRange(2026, 12)).expenseTotal, 31);
});

test("a changed source posts an adjustment and does not replace the original", () => {
  const [original] = squareFacts({ ...square, discounts: 0, refunds: 0, tips: 0, tax: 0, inStoreFees: 0, grubhubGross: 0 });
  const again = planPostings([{ sourceKey: original.sourceKey, amount: original.amount }], [original]);
  assert.equal(again.length, 0);
  const changed = { ...original, amount: original.amount + 4 };
  const delta = planPostings([{ sourceKey: original.sourceKey, amount: original.amount }], [changed]);
  assert.equal(delta.length, 1);
  assert.equal(delta[0].source, "adjustment");
  assert.equal(delta[0].amount, 4);
  assert.equal(delta[0].sourceKey, original.sourceKey);
  const net = planPostings(
    [
      { sourceKey: original.sourceKey, amount: original.amount },
      { sourceKey: original.sourceKey, amount: 4 },
    ],
    [changed],
  );
  assert.equal(net.length, 0);
});

test("cents split across a week keeps the original total", () => {
  const parts = splitCents(10, 3);
  assert.deepEqual(parts, [3.33, 3.33, 3.34]);
  assert.equal(changeRatio(110, 100), 0.1);
  assert.equal(changeRatio(5, 0), null);
});

test("PDF and Excel exports include the profit and leave the other location out", () => {
  const pnl = buildPnl(asEntries(squareFacts(square)), "glendale", monthRange(2026, 12));
  const report: ExportStatement = {
    statement: pnl,
    priorProfit: 80,
    locationNames: { glendale: "Glendale", avondale: "Avondale", all: "Todos" },
    labels: {
      title: "Estado de resultados",
      period: "Periodo",
      income: "Ingresos",
      contra: "Menos",
      cogs: "Costo de comida",
      expenses: "Gastos",
      incomeTotal: "Ingreso neto",
      expenseTotal: "Gastos totales",
      profit: "Utilidad",
      liabilities: "Pasivos",
      payouts: "Pagos",
      combined: "Combinado",
      location: "Local",
      account: "Cuenta",
      amount: "Monto",
      prior: "Anterior",
      priorProfit: "Utilidad anterior",
      contributions: "Aportaciones",
    },
  };
  const pdf = pnlToPdf(report).toString("latin1");
  assert.match(pdf, /^%PDF-1.4/);
  assert.match(pdf, /Utilidad/);
  assert.match(pdf, /Glendale/);
  assert.equal(pdf.includes("Avondale"), false);
  const sheet = readXlsx(pnlToXlsx(report)).get("P&L");
  assert.ok(sheet);
  const values = [...sheet.values()].flatMap((row) => [...row.values()].map((cell) => String(cell.value ?? "")));
  assert.ok(values.some((value) => value.includes("100.00") || value.includes("$100.00")));
  assert.equal(values.some((value) => value.includes("Avondale")), false);
});

function asEntries(lines: ReturnType<typeof squareFacts>): PnlEntry[] {
  const names: Record<string, { kind: PnlEntry["kind"]; name: string }> = {
    "4100": { kind: "income", name: "Square sales" },
    "4110": { kind: "income", name: "DoorDash sales" },
    "4120": { kind: "income", name: "Uber Eats sales" },
    "4190": { kind: "contra_income", name: "Discounts" },
    "4191": { kind: "contra_income", name: "Refunds" },
    "2100": { kind: "liability", name: "Tips" },
    "2200": { kind: "liability", name: "Tax" },
    "5200": { kind: "expense", name: "Labor" },
    "6300": { kind: "expense", name: "Commissions" },
    "6310": { kind: "expense", name: "Card fees" },
    "1300": { kind: "memo", name: "Payouts" },
  };
  return lines.map((line) => ({
    locationId: line.locationId,
    date: line.date,
    accountCode: line.accountCode,
    kind: names[line.accountCode].kind,
    name: names[line.accountCode].name,
    amount: line.amount,
  }));
}
