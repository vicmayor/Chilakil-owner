-- Additive. The business is an LLC. Schedule C is the starting map.
-- taxLineCustom marks a line the owner edited, so a preset change leaves it alone.
-- Does not change amounts or delete rows.

ALTER TABLE "Account" ADD COLUMN "taxLineCustom" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "AccountingSettings" (
    "id" TEXT NOT NULL,
    "taxPreset" TEXT NOT NULL DEFAULT 'schedule_c',

    CONSTRAINT "AccountingSettings_pkey" PRIMARY KEY ("id")
);

INSERT INTO "AccountingSettings" ("id", "taxPreset") VALUES ('default', 'schedule_c');

-- A line that already differs from Schedule C was edited by the owner.
-- Keep it when the preset later changes.
UPDATE "Account" AS a
SET "taxLineCustom" = true
WHERE a."taxLine" <> ''
  AND a."taxLine" IS DISTINCT FROM (
    CASE a."code"
      WHEN '4100' THEN 'Sch C · 1 Gross receipts'
      WHEN '4110' THEN 'Sch C · 1 Gross receipts'
      WHEN '4120' THEN 'Sch C · 1 Gross receipts'
      WHEN '4190' THEN 'Sch C · 2 Returns and allowances'
      WHEN '4191' THEN 'Sch C · 2 Returns and allowances'
      WHEN '5100' THEN 'Sch C · 36 Purchases'
      WHEN '5200' THEN 'Sch C · 26 Wages'
      WHEN '6100' THEN 'Sch C · 20b Rent'
      WHEN '6200' THEN 'Sch C · 25 Utilities'
      WHEN '6300' THEN 'Sch C · 10 Commissions and fees'
      WHEN '6310' THEN 'Sch C · 10 Commissions and fees'
      WHEN '6400' THEN 'Sch C · 22 Supplies'
      WHEN '6500' THEN 'Sch C · 8 Advertising'
      WHEN '6900' THEN 'Sch C · 27a Other expenses'
      WHEN '2100' THEN 'Not on Schedule C · tips payable'
      WHEN '2200' THEN 'Not on Schedule C · sales tax collected'
      WHEN '1300' THEN 'Not on Schedule C · cash memo'
      ELSE NULL
    END
  );
