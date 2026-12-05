-- Additive. Cash wages are their own rows. Nothing is deleted or rewritten.
-- A correction is another CashWagePayment. The ledger still posts an adjustment
-- when a source key's net changes, and does not remove the original entry.

CREATE TABLE "PayrollWorker" (
    "id" TEXT NOT NULL,
    "teamEmployeeId" TEXT,
    "name" TEXT NOT NULL,
    "payMethod" TEXT NOT NULL DEFAULT 'payroll',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PayrollWorker_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PayrollWorker_teamEmployeeId_key" ON "PayrollWorker"("teamEmployeeId");

CREATE TABLE "CashWagePayment" (
    "id" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "periodStart" TEXT NOT NULL,
    "periodEnd" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "hoursPeriodId" TEXT,
    "adjustsPaymentId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CashWagePayment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CashWagePayment_locationId_periodStart_idx" ON "CashWagePayment"("locationId", "periodStart");
CREATE INDEX "CashWagePayment_workerId_periodStart_idx" ON "CashWagePayment"("workerId", "periodStart");
CREATE INDEX "CashWagePayment_date_idx" ON "CashWagePayment"("date");
CREATE INDEX "CashWagePayment_createdById_idx" ON "CashWagePayment"("createdById");

ALTER TABLE "CashWagePayment" ADD CONSTRAINT "CashWagePayment_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "PayrollWorker"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CashWagePayment" ADD CONSTRAINT "CashWagePayment_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CashWagePayment" ADD CONSTRAINT "CashWagePayment_hoursPeriodId_fkey" FOREIGN KEY ("hoursPeriodId") REFERENCES "EmployeeHoursPeriod"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CashWagePayment" ADD CONSTRAINT "CashWagePayment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
