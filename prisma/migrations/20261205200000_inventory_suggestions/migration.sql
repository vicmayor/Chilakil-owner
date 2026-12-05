-- Additive history for inventory suggestions.
-- Does not change Team inventory rows, sales ingest tables, or auth.
-- Glendale and Avondale stay on separate rows. Nothing here is written back to Team or Square.

-- Status changes learned from Team inventory-events, or from sync snapshots when that endpoint is missing.
CREATE TABLE "InventoryStatusEvent" (
    "id" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "action" TEXT,
    "statusBefore" TEXT,
    "statusAfter" TEXT,
    "purchase" TEXT,
    "delivery" TEXT,
    "at" TIMESTAMP(3) NOT NULL,
    "actorLabel" TEXT,
    "hasPhoto" BOOLEAN NOT NULL DEFAULT false,
    "barcode" TEXT,
    "dedupeKey" TEXT NOT NULL,

    CONSTRAINT "InventoryStatusEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "InventoryStatusEvent_dedupeKey_key" ON "InventoryStatusEvent"("dedupeKey");
CREATE INDEX "InventoryStatusEvent_locationId_itemId_at_idx" ON "InventoryStatusEvent"("locationId", "itemId", "at");
CREATE INDEX "InventoryStatusEvent_barcode_idx" ON "InventoryStatusEvent"("barcode");

ALTER TABLE "InventoryStatusEvent" ADD CONSTRAINT "InventoryStatusEvent_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Barcodes logged against a catalog product. Used to spot a scan on the wrong product, and kept for later reorder ideas.
CREATE TABLE "InventoryKnownBarcode" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "barcode" TEXT NOT NULL,
    "seenCount" INTEGER NOT NULL DEFAULT 1,
    "firstSeenAt" TIMESTAMP(3) NOT NULL,
    "lastSeenAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InventoryKnownBarcode_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "InventoryKnownBarcode_itemId_barcode_key" ON "InventoryKnownBarcode"("itemId", "barcode");
CREATE INDEX "InventoryKnownBarcode_barcode_idx" ON "InventoryKnownBarcode"("barcode");

-- Per-location cursor for GET /api/v1/inventory-events. source "missing" means the endpoint returned 404.
CREATE TABLE "InventoryEventCursor" (
    "locationId" TEXT NOT NULL,
    "cursorMs" BIGINT NOT NULL DEFAULT 0,
    "source" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InventoryEventCursor_pkey" PRIMARY KEY ("locationId")
);

ALTER TABLE "InventoryEventCursor" ADD CONSTRAINT "InventoryEventCursor_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Read-only Square order lines. One location per row.
CREATE TABLE "SquareOrderLine" (
    "id" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "squareOrderId" TEXT NOT NULL,
    "lineUid" TEXT NOT NULL,
    "orderedAt" TIMESTAMP(3) NOT NULL,
    "phoenixDate" TEXT NOT NULL,
    "itemName" TEXT NOT NULL,
    "catalogObjectId" TEXT,
    "quantity" DECIMAL(14,3) NOT NULL,
    "grossCents" INTEGER,
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SquareOrderLine_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SquareOrderLine_locationId_squareOrderId_lineUid_key" ON "SquareOrderLine"("locationId", "squareOrderId", "lineUid");
CREATE INDEX "SquareOrderLine_locationId_phoenixDate_idx" ON "SquareOrderLine"("locationId", "phoenixDate");

ALTER TABLE "SquareOrderLine" ADD CONSTRAINT "SquareOrderLine_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Editable Square item → inventory product map. One plate can point at several products.
CREATE TABLE "InventorySalesMap" (
    "id" TEXT NOT NULL,
    "squareName" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "unitsPerSale" DECIMAL(12,3) NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InventorySalesMap_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "InventorySalesMap_squareName_itemId_key" ON "InventorySalesMap"("squareName", "itemId");

-- One run-out alert per product, location, and Phoenix day.
CREATE TABLE "InventoryRunoutNotice" (
    "id" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryRunoutNotice_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "InventoryRunoutNotice_locationId_itemId_date_key" ON "InventoryRunoutNotice"("locationId", "itemId", "date");

CREATE TABLE "SquareLineSyncState" (
    "locationId" TEXT NOT NULL,
    "lastSuccessAt" TIMESTAMP(3),
    "lastError" TEXT,
    "coveredThrough" TEXT,

    CONSTRAINT "SquareLineSyncState_pkey" PRIMARY KEY ("locationId")
);

ALTER TABLE "SquareLineSyncState" ADD CONSTRAINT "SquareLineSyncState_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;
