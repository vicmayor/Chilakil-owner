-- Additive. Square payouts, checking CSV rows, remembered rules, and statement balances.
-- Re-importing a CSV does not delete or rewrite a row that is already here.
-- A changed payout amount is an adjusting ledger entry, not a deleted one.

CREATE TABLE "SquarePayout" (
    "id" TEXT NOT NULL,
    "squarePayoutId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "arrivalDate" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "destinationType" TEXT NOT NULL DEFAULT '',
    "payoutType" TEXT NOT NULL DEFAULT '',
    "endToEndId" TEXT NOT NULL DEFAULT '',
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,

    CONSTRAINT "SquarePayout_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SquarePayout_squarePayoutId_key" ON "SquarePayout"("squarePayoutId");
CREATE INDEX "SquarePayout_locationId_arrivalDate_idx" ON "SquarePayout"("locationId", "arrivalDate");

CREATE TABLE "BankImport" (
    "id" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "filename" TEXT NOT NULL DEFAULT '',
    "added" INTEGER NOT NULL DEFAULT 0,
    "skipped" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BankImport_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "BankImport_locationId_month_idx" ON "BankImport"("locationId", "month");

CREATE TABLE "BankTransaction" (
    "id" TEXT NOT NULL,
    "importId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "suggestedAccountCode" TEXT NOT NULL DEFAULT '',
    "accountCode" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'pending',
    "matchedPayoutId" TEXT NOT NULL DEFAULT '',
    "matchedLedgerKey" TEXT NOT NULL DEFAULT '',
    "note" TEXT NOT NULL DEFAULT '',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BankTransaction_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BankTransaction_locationId_fingerprint_key" ON "BankTransaction"("locationId", "fingerprint");
CREATE INDEX "BankTransaction_locationId_date_idx" ON "BankTransaction"("locationId", "date");
CREATE INDEX "BankTransaction_status_idx" ON "BankTransaction"("status");

CREATE TABLE "BankRule" (
    "id" TEXT NOT NULL,
    "keyword" TEXT NOT NULL,
    "accountCode" TEXT NOT NULL,
    "locationId" TEXT NOT NULL DEFAULT '',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BankRule_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "BankRule_active_idx" ON "BankRule"("active");

CREATE TABLE "BankColumnMap" (
    "id" TEXT NOT NULL,
    "date" TEXT NOT NULL DEFAULT 'Date',
    "description" TEXT NOT NULL DEFAULT 'Description',
    "amount" TEXT NOT NULL DEFAULT 'Amount',
    "debit" TEXT NOT NULL DEFAULT '',
    "credit" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "BankColumnMap_pkey" PRIMARY KEY ("id")
);

INSERT INTO "BankColumnMap" ("id") VALUES ('default');

CREATE TABLE "BankBalanceSnapshot" (
    "id" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "startingBalance" DECIMAL(12,2) NOT NULL,
    "endingBalance" DECIMAL(12,2),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BankBalanceSnapshot_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "BankBalanceSnapshot_locationId_month_createdAt_idx" ON "BankBalanceSnapshot"("locationId", "month", "createdAt");

ALTER TABLE "SquarePayout" ADD CONSTRAINT "SquarePayout_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SquarePayout" ADD CONSTRAINT "SquarePayout_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "BankImport" ADD CONSTRAINT "BankImport_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BankImport" ADD CONSTRAINT "BankImport_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BankTransaction" ADD CONSTRAINT "BankTransaction_importId_fkey" FOREIGN KEY ("importId") REFERENCES "BankImport"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BankTransaction" ADD CONSTRAINT "BankTransaction_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BankTransaction" ADD CONSTRAINT "BankTransaction_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BankRule" ADD CONSTRAINT "BankRule_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BankBalanceSnapshot" ADD CONSTRAINT "BankBalanceSnapshot_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BankBalanceSnapshot" ADD CONSTRAINT "BankBalanceSnapshot_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
