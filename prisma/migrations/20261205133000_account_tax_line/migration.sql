-- Additive. Tax-line label for the accountant pack.
-- Does not change existing amounts, delete rows, or alter other tables.
-- Existing accounts get an empty label; the app fills the Schedule C default
-- only while the label is still empty, so a later rename is kept.

ALTER TABLE "Account" ADD COLUMN "taxLine" TEXT NOT NULL DEFAULT '';
