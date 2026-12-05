import test from "node:test";
import assert from "node:assert/strict";
import { readXlsx } from "./xlsx-lite";
import { accountsAfterPreset, groupByTaxLine, payrollSummary, presetLine, tptReport, vendorTotals, type TaxMapEntry } from "./tax-pack";
import { workbookXlsx } from "./accounting-export";

test("tax lines follow the account mapping and can be changed", () => {
  const entries: TaxMapEntry[] = [
    { locationId: "glendale", date: "2026-03-01", accountCode: "6100", taxLine: "Sch C · 20b Rent", kind: "expense", amount: 1200 },
    { locationId: "glendale", date: "2026-04-01", accountCode: "6900", taxLine: "Sch C · 20b Rent", kind: "expense", amount: 300 },
    { locationId: "glendale", date: "2026-05-01", accountCode: "6500", taxLine: "Sch C · 8 Advertising", kind: "expense", amount: 80 },
    { locationId: "avondale", date: "2026-03-01", accountCode: "6100", taxLine: "Sch C · 20b Rent", kind: "expense", amount: 9000 },
    { locationId: "glendale", date: "2026-01-02", accountCode: "2100", taxLine: "Not on Schedule C · tips payable", kind: "liability", amount: 40 },
    { locationId: "glendale", date: "2025-12-31", accountCode: "6100", taxLine: "Sch C · 20b Rent", kind: "expense", amount: 500 },
  ];
  const groups = groupByTaxLine(entries, "glendale", { start: "2026-01-01", end: "2026-12-31" });
  const rent = groups.find((group) => group.taxLine === "Sch C · 20b Rent");
  assert.equal(rent?.amount, 1500);
  assert.equal(rent?.role, "deduction");
  assert.equal(groups.find((group) => group.taxLine.startsWith("Not on Schedule C"))?.role, "excluded");
  assert.equal(groups.some((group) => group.amount === 9000), false);

  const remapped = entries.map((entry) =>
    entry.accountCode === "6100" && entry.locationId === "glendale" ? { ...entry, taxLine: "Sch C · 27a Other expenses" } : entry,
  );
  const moved = groupByTaxLine(remapped, "glendale", { start: "2026-01-01", end: "2026-12-31" });
  assert.equal(moved.find((group) => group.taxLine === "Sch C · 20b Rent")?.amount, 300);
  assert.equal(moved.find((group) => group.taxLine === "Sch C · 27a Other expenses")?.amount, 1200);
  const combined = groupByTaxLine(entries, "all", { start: "2026-01-01", end: "2026-12-31" });
  assert.equal(combined.find((group) => group.taxLine === "Sch C · 20b Rent")?.amount, 10500);
});

test("the LLC starts on Schedule C and a preset change keeps edited lines", () => {
  assert.equal(presetLine("schedule_c", "6100"), "Sch C · 20b Rent");
  const accounts = [
    { code: "6100", taxLine: presetLine("schedule_c", "6100"), custom: false },
    { code: "6500", taxLine: "Ads on the trailer", custom: true },
    { code: "5200", taxLine: presetLine("schedule_c", "5200"), custom: false },
  ];
  const asPartnership = accountsAfterPreset(accounts, "form_1065");
  assert.equal(asPartnership.find((row) => row.code === "6100")?.taxLine, "1065 · 13 Rent");
  assert.equal(asPartnership.find((row) => row.code === "6500")?.taxLine, "Ads on the trailer");
  assert.equal(asPartnership.find((row) => row.code === "5200")?.taxLine, "1065 · 9 Salaries and wages");
  const asScorp = accountsAfterPreset(asPartnership, "form_1120s");
  assert.equal(asScorp.find((row) => row.code === "6100")?.taxLine, "1120-S · 11 Rents");
  assert.equal(asScorp.find((row) => row.code === "6500")?.taxLine, "Ads on the trailer");
  assert.equal(asScorp.find((row) => row.code === "6500")?.custom, true);
});

test("Arizona TPT the restaurant owes is Square only; marketplaces remit their own", () => {
  const rows = [
    { locationId: "glendale" as const, date: "2026-01-15", source: "square" as const, amount: 100 },
    { locationId: "glendale" as const, date: "2026-01-20", source: "ubereats" as const, amount: 40 },
    { locationId: "glendale" as const, date: "2026-02-02", source: "square" as const, amount: 10 },
    { locationId: "glendale" as const, date: "2026-04-01", source: "doordash" as const, amount: 7 },
    { locationId: "avondale" as const, date: "2026-01-15", source: "square" as const, amount: 25 },
    { locationId: "glendale" as const, date: "2025-12-31", source: "square" as const, amount: 99 },
  ];
  const glendale = tptReport(rows, "glendale", 2026);
  assert.equal(glendale.combined, false);
  assert.equal(glendale.doorDashNote, true);
  assert.equal(glendale.months[0].restaurantOwes, 100);
  assert.equal(glendale.months[0].marketplaceRemits, 40);
  assert.equal(glendale.months[0].uber, 40);
  assert.equal(glendale.quarters[0].restaurantOwes, 110);
  assert.equal(glendale.quarters[0].marketplaceRemits, 40);
  assert.equal(glendale.quarters[1].doordash, 7);
  assert.equal(glendale.quarters[1].restaurantOwes, 0);
  assert.equal(glendale.yearTotal.restaurantOwes, 110);
  assert.equal(glendale.yearTotal.marketplaceRemits, 47);
  assert.notEqual(glendale.yearTotal.restaurantOwes, 110 + 47);
  const avondale = tptReport(rows, "avondale", 2026);
  assert.equal(avondale.yearTotal.restaurantOwes, 25);
  assert.equal(avondale.yearTotal.marketplaceRemits, 0);
  const all = tptReport(rows, "all", 2026);
  assert.equal(all.combined, true);
  assert.equal(all.yearTotal.restaurantOwes, 135);
  assert.equal(all.months[0].square, 125);
});

test("payroll and 1099 flags stay on the selected location", () => {
  const payroll = payrollSummary(
    [
      { locationId: "glendale", employeeId: "a", employeeName: "Ana", date: "2026-06-01", hours: 8, hourlyRate: 15 },
      { locationId: "avondale", employeeId: "b", employeeName: "Ben", date: "2026-06-01", hours: 4, hourlyRate: 20 },
      { locationId: "glendale", employeeId: "a", employeeName: "Ana", date: "2025-12-31", hours: 10, hourlyRate: 15 },
    ],
    "glendale",
    2026,
  );
  assert.equal(payroll.combined, false);
  assert.equal(payroll.hours, 8);
  assert.equal(payroll.pay, 120);
  assert.equal(payroll.people.length, 1);
  const both = payrollSummary(
    [
      { locationId: "glendale", employeeId: "a", employeeName: "Ana", date: "2026-06-01", hours: 8, hourlyRate: 15 },
      { locationId: "avondale", employeeId: "b", employeeName: "Ben", date: "2026-06-01", hours: 4, hourlyRate: 20 },
    ],
    "all",
    2026,
  );
  assert.equal(both.combined, true);
  assert.equal(both.pay, 200);

  const vendors = vendorTotals(
    [
      { locationId: "glendale", date: "2026-02-01", vendor: "Shamrock", amount: 599.99, kind: "cogs" },
      { locationId: "glendale", date: "2026-03-01", vendor: "Shamrock", amount: 0.01, kind: "expense" },
      { locationId: "glendale", date: "2026-04-01", vendor: "SRP", amount: 400, kind: "expense" },
      { locationId: "avondale", date: "2026-04-01", vendor: "SRP", amount: 500, kind: "expense" },
      { locationId: "glendale", date: "2026-05-01", vendor: "Tips jar", amount: 1000, kind: "liability" },
    ],
    "glendale",
    2026,
  );
  assert.equal(vendors.find((row) => row.vendor === "Shamrock")?.form1099, true);
  assert.equal(vendors.find((row) => row.vendor === "Shamrock")?.amount, 600);
  assert.equal(vendors.find((row) => row.vendor === "SRP")?.form1099, false);
  assert.equal(vendors.some((row) => row.vendor === "Tips jar"), false);
  const combinedVendors = vendorTotals(
    [
      { locationId: "glendale", date: "2026-04-01", vendor: "SRP", amount: 400, kind: "expense" },
      { locationId: "avondale", date: "2026-04-01", vendor: "SRP", amount: 500, kind: "expense" },
    ],
    "all",
    2026,
  );
  assert.equal(combinedVendors[0].amount, 900);
  assert.equal(combinedVendors[0].form1099, true);
});

test("the accountant workbook has one tab per report", () => {
  const book = workbookXlsx([
    { name: "P&L", rows: [["Profit", "10"]] },
    { name: "Tax lines", rows: [["Sch C · 26 Wages", "20"]] },
    { name: "TPT", rows: [["Restaurant owes", "3"]] },
    { name: "Payroll", rows: [["Hours", "8"]] },
    { name: "Vendors", rows: [["Shamrock", "600"]] },
    { name: "Receipts", rows: [["receipt.pdf"]] },
  ]);
  const sheets = readXlsx(book);
  assert.equal(sheets.size, 6);
  assert.match(String([...sheets.get("TPT")!.values()][0].get("A")?.value), /Restaurant owes/);
  assert.match(String([...sheets.get("Tax lines")!.values()][0].get("A")?.value), /Wages/);
});
