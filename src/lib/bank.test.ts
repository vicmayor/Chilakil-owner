import test from "node:test";
import assert from "node:assert/strict";
import {
  assignFingerprints,
  DEFAULT_COLUMN_MAP,
  importStatus,
  matchBankLines,
  parseBankCsv,
  payoutGap,
  reconcileMonth,
  suggestCategory,
  unseenDrafts,
  BUILTIN_BANK_RULES,
} from "./bank";
import { mapPayout } from "./square-payouts";
import { payoutLedgerLine } from "./bank";
import { planPostings } from "./accounting";

const csv = `Date,Description,Amount
12/01/2026,Square payout,"$1,200.50"
12/02/2026,SRP electric,-80.00
12/02/2026,SRP electric,-80.00
12/03/2026,"Shamrock, produce",(45.25)
`;

test("the checking CSV uses the mapped columns and keeps two identical lines", () => {
  const parsed = parseBankCsv(csv, DEFAULT_COLUMN_MAP);
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.rows.length, 4);
  assert.equal(parsed.rows[0].date, "2026-12-01");
  assert.equal(parsed.rows[0].amount, 1200.5);
  assert.equal(parsed.rows[2].description, "SRP electric");
  assert.equal(parsed.rows[3].amount, -45.25);
  const drafted = assignFingerprints(parsed.rows);
  assert.equal(drafted[1].fingerprint, drafted[2].fingerprint.replace(/#2$/, ""));
  assert.match(drafted[2].fingerprint, /#2$/);
  const again = assignFingerprints(parsed.rows);
  assert.equal(unseenDrafts(again, new Set(drafted.map((row) => row.fingerprint))).length, 0);
  const withExtra = assignFingerprints([parsed.rows[1], parsed.rows[1], parsed.rows[1]]);
  const added = unseenDrafts(withExtra, new Set(drafted.map((row) => row.fingerprint)));
  assert.equal(added.length, 1);
  assert.match(added[0].fingerprint, /#3$/);
});

test("debit and credit columns are mapped, and a missing amount column is reported", () => {
  const split = parseBankCsv("Posted,Details,Debit,Credit\n2026-12-04,Rent,1500,\n2026-12-05,Deposit,,40", {
    ...DEFAULT_COLUMN_MAP,
    date: "Posted",
    description: "Details",
    amount: "",
    debit: "Debit",
    credit: "Credit",
  });
  assert.deepEqual(split.errors, []);
  assert.equal(split.rows[0].amount, -1500);
  assert.equal(split.rows[1].amount, 40);
  const missing = parseBankCsv("When,What\n2026-12-01,Nope", DEFAULT_COLUMN_MAP);
  assert.ok(missing.errors.includes("amount"));
  assert.equal(missing.rows.length, 0);
});

test("a payout and an expense match once, and the other location stays unmatched", () => {
  const lines = assignFingerprints([
    { date: "2026-12-01", description: "Square payout", amount: 100 },
    { date: "2026-12-02", description: "SRP electric", amount: -80 },
    { date: "2026-12-02", description: "SRP electric", amount: -80 },
  ]);
  const tagged = lines.map((line, index) => ({ ...line, locationId: index === 2 ? "avondale" as const : "glendale" as const }));
  const matches = matchBankLines(tagged, [
    { id: "po_1", locationId: "glendale", date: "2026-12-01", amount: 100, kind: "payout", label: "payout" },
    { id: "exp_1", locationId: "glendale", date: "2026-12-04", amount: 80, kind: "expense", label: "SRP" },
    { id: "exp_2", locationId: "avondale", date: "2026-12-02", amount: 80, kind: "expense", label: "SRP avondale" },
  ]);
  assert.equal(matches.length, 3);
  assert.equal(matches.find((match) => match.fingerprint === tagged[0].fingerprint)?.candidate.id, "po_1");
  assert.equal(matches.find((match) => match.fingerprint === tagged[1].fingerprint)?.candidate.id, "exp_1");
  assert.equal(matches.find((match) => match.fingerprint === tagged[2].fingerprint)?.candidate.locationId, "avondale");
  const suggestion = suggestCategory("SRP December", BUILTIN_BANK_RULES, "glendale");
  assert.equal(suggestion.accountCode, "6200");
  assert.equal(suggestCategory("Mystery", [{ keyword: "mystery", accountCode: "6900", locationId: "avondale" }], "glendale").locationId, "avondale");
});

test("reconciliation uses checked lines only and compares the statement ending", () => {
  const recon = reconcileMonth({
    starting: 100,
    statementEnding: 125,
    lines: [
      { amount: 40, included: true },
      { amount: -15, included: true },
      { amount: -9, included: false },
    ],
  });
  assert.equal(recon.deposits, 40);
  assert.equal(recon.expenses, 15);
  assert.equal(recon.ending, 125);
  assert.equal(recon.difference, 0);
  assert.equal(recon.pending, 1);
  const status = importStatus(["2026-12"], [
    { locationId: "glendale", date: "2026-12-01", status: "pending" },
    { locationId: "avondale", date: "2026-12-01", status: "confirmed" },
  ], "glendale");
  assert.equal(status[0].imported, true);
  assert.equal(status[0].pending, 1);
});

test("a paid bank payout posts to checking and a later failure adjusts it", () => {
  const fact = mapPayout(
    {
      id: "po_1",
      status: "PAID",
      amount_money: { amount: 2500, currency: "USD" },
      destination: { type: "BANK_ACCOUNT" },
      arrival_date: "2026-12-02",
      type: "BATCH",
    },
    "glendale",
  );
  assert.equal(fact?.amount, 25);
  const [line] = payoutLedgerLine(fact!);
  assert.equal(line.accountCode, "1010");
  assert.equal(line.sourceKey, "square-payout:po_1");
  const failed = payoutLedgerLine({ ...fact!, status: "FAILED" });
  assert.equal(failed[0]?.amount, 0);
  const adjustment = planPostings([{ sourceKey: line.sourceKey, amount: line.amount }], failed);
  assert.equal(adjustment.length, 1);
  assert.equal(adjustment[0].source, "adjustment");
  assert.equal(adjustment[0].amount, -25);
  const card = payoutLedgerLine({ ...fact!, destinationType: "CARD" });
  assert.equal(card.length, 0);
  const gap = payoutGap(
    [{ locationId: "glendale", arrivalDate: "2026-12-02", amount: 90, status: "PAID", destinationType: "BANK_ACCOUNT" }],
    [{ locationId: "glendale", date: "2026-12-01", netSales: 100, tips: 5, tax: 8, cardFees: 3 }],
    ["glendale", "avondale"],
    { start: "2026-12-01", end: "2026-12-31" },
  );
  assert.equal(gap[0].deposits, 90);
  assert.equal(gap[0].expected, 110);
  assert.equal(gap[0].gap, -20);
  assert.equal(gap[1].deposits, 0);
});
