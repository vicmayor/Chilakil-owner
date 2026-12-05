import { NextRequest } from "next/server";
import { requireSession } from "@/lib/auth";
import { getLocationScope } from "@/lib/scope";
import { getLang } from "@/lib/lang";
import { dict, scopeName } from "@/lib/i18n";
import { phoenixToday } from "@/lib/dates";
import { moneyExact } from "@/lib/format";
import { isLocationId, LOCATIONS } from "@/lib/location";
import { linesToPdf, workbookXlsx, zipBuffers, type WorkbookSheet } from "@/lib/accounting-export";
import { CASH_WAGE_SHEET, OWNER_CONTRIBUTION_SHEET } from "@/lib/tax-pack";
import { loadTaxInputs, syncLedger, taxViews } from "@/lib/accounting-store";

export async function GET(request: NextRequest) {
  const session = await requireSession();
  if (session.role !== "owner") return new Response("Forbidden", { status: 403 });
  const lang = await getLang();
  const t = dict(lang).accounting;
  const scope = await getLocationScope();
  const raw = request.nextUrl.searchParams.get("year") ?? "";
  const year = /^\d{4}$/.test(raw) ? Number(raw) : Number(phoenixToday().slice(0, 4));
  await syncLedger(session.id);
  const loaded = await loadTaxInputs(year);
  const pack = taxViews(scope, year, lang, loaded);
  const place = scopeName(lang, scope);
  const sheets: WorkbookSheet[] = [
    {
      name: "P&L",
      rows: [
        [t.disclaimer],
        [t.taxesTitle, String(year), place],
        [t.incomeTotal, moneyExact(pack.pnl.incomeTotal)],
        [t.expenseTotal, moneyExact(pack.pnl.expenseTotal)],
        [t.profit, moneyExact(pack.pnl.profit)],
        [],
        ...pack.pnl.income.map((row) => [row.code, row.name, moneyExact(row.amount)]),
        ...pack.pnl.contra.map((row) => [row.code, row.name, moneyExact(row.amount)]),
        ...pack.pnl.cogs.map((row) => [row.code, row.name, moneyExact(row.amount)]),
        ...pack.pnl.expenses.map((row) => [row.code, row.name, moneyExact(row.amount)]),
        ...(pack.pnl.combined ? pack.pnl.byLocation.map((part) => [LOCATIONS[part.locationId].shortName, moneyExact(part.profit)]) : []),
      ],
    },
    {
      name: "Tax lines",
      rows: [[t.taxLine, t.amount], ...pack.groups.map((group) => [group.taxLine, moneyExact(group.amount), group.role])],
    },
    {
      name: "TPT",
      rows: [
        [t.tptDoorDash],
        ["", t.squareTax, t.uberTax, t.doorDashTax, t.tptOwes, t.tptMarketplace],
        ...pack.tpt.quarters.map((row) => [row.key, moneyExact(row.square), moneyExact(row.uber), moneyExact(row.doordash), moneyExact(row.restaurantOwes), moneyExact(row.marketplaceRemits)]),
        ...pack.tpt.months.map((row) => [row.key, moneyExact(row.square), moneyExact(row.uber), moneyExact(row.doordash), moneyExact(row.restaurantOwes), moneyExact(row.marketplaceRemits)]),
      ],
    },
    {
      name: "Payroll",
      rows: [
        [t.hours, String(pack.payroll.hours)],
        [t.pay, moneyExact(pack.payroll.pay)],
        [],
        ...pack.payroll.people.map((person) => [person.employeeName, LOCATIONS[person.locationId].shortName, String(person.hours), moneyExact(person.pay)]),
      ],
    },
    {
      name: CASH_WAGE_SHEET,
      rows: [
        [t.cashFlagNote],
        [t.workerName, "Q1", "Q2", "Q3", "Q4", t.cashYear, t.cashFlag],
        ...pack.cash.workers.map((person) => [
          person.workerName,
          moneyExact(person.quarters[0].amount),
          moneyExact(person.quarters[1].amount),
          moneyExact(person.quarters[2].amount),
          moneyExact(person.quarters[3].amount),
          moneyExact(person.yearTotal),
          t.cashFlag,
        ]),
        [],
        [t.workerName, t.location, t.date, t.payWeek, t.amount, t.estimateVsPaid, t.note, t.paidFrom],
        ...pack.cashLines.map((row) => [
          row.workerName,
          isLocationId(row.locationId) ? LOCATIONS[row.locationId].shortName : row.locationId,
          row.date,
          `${row.periodStart} – ${row.periodEnd}`,
          moneyExact(row.amount),
          row.estimatedPay == null ? "" : moneyExact(row.estimatedPay),
          row.note,
          row.paidFrom === "owner" ? t.paidOwner : t.paidBusiness,
        ]),
      ],
    },
    {
      name: OWNER_CONTRIBUTION_SHEET,
      rows: [
        [t.contributionsNote],
        [t.location, t.cashYear],
        ...pack.contributions.byLocation.map((part) => [LOCATIONS[part.locationId].shortName, moneyExact(part.amount)]),
        ...pack.contributions.quarters.map((quarter) => [quarter.quarter, moneyExact(quarter.amount)]),
        [t.cashYear, moneyExact(pack.contributions.yearTotal)],
      ],
    },
    {
      name: "Vendors",
      rows: [[t.vendor, t.amount, t.form1099], ...pack.vendors.map((vendor) => [vendor.vendor, moneyExact(vendor.amount), vendor.form1099 ? t.form1099 : t.under600])],
    },
    {
      name: "Receipts",
      rows: [[t.date, t.location, t.vendor, t.receipt], ...pack.receipts.map((receipt) => [receipt.date, receipt.locationId, receipt.vendor, receipt.name])],
    },
  ];
  const pdf = linesToPdf([
    t.taxesTitle,
    t.disclaimer,
    `${year} · ${place}`,
    `${t.profit} ${moneyExact(pack.pnl.profit)}`,
    `${t.tptOwes} ${moneyExact(pack.tpt.yearTotal.restaurantOwes)}`,
    `${t.tptMarketplace} ${moneyExact(pack.tpt.yearTotal.marketplaceRemits)}`,
    `${t.payroll} ${moneyExact(pack.payroll.pay)}`,
    `${t.cashWages} ${moneyExact(pack.cash.yearTotal)}`,
    `${t.contributions} ${moneyExact(pack.contributions.yearTotal)}`,
    t.contributionsNote,
    t.cashFlagNote,
    `${t.form1099} ${pack.vendors.filter((vendor) => vendor.form1099).length}`,
    `${t.receipts} ${pack.receipts.length}`,
    t.tptDoorDash,
  ]);
  const zip = zipBuffers([
    { name: `resumen-${year}.pdf`, data: pdf },
    { name: `libros-${year}.xlsx`, data: workbookXlsx(sheets) },
  ]);
  return new Response(new Uint8Array(zip), {
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="paquete-contadora-${year}.zip"`,
      "cache-control": "private, no-store",
    },
  });
}
