-- Additive. Existing rows count as paid from the business.
-- A personal-fund payment is still a new ledger row, never an update of an old one.

ALTER TABLE "LedgerEntry" ADD COLUMN "paidFrom" TEXT NOT NULL DEFAULT 'business';

ALTER TABLE "CashWagePayment" ADD COLUMN "paidFrom" TEXT NOT NULL DEFAULT 'business';
ALTER TABLE "CashWagePayment" ADD COLUMN "receiptMime" TEXT;
ALTER TABLE "CashWagePayment" ADD COLUMN "receiptName" TEXT;
ALTER TABLE "CashWagePayment" ADD COLUMN "receiptData" BYTEA;
