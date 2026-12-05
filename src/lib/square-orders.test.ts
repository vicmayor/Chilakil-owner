import test from "node:test";
import assert from "node:assert/strict";
import { normalizeSquareName, parseSquareOrders, usageByInventoryItem } from "./square-orders";

test("Square order lines parse quantities and subtract returns", () => {
  const lines = parseSquareOrders({
    orders: [
      {
        id: "order-1",
        closed_at: "2026-12-05T18:30:00Z",
        state: "COMPLETED",
        line_items: [
          {
            uid: "line-a",
            name: "Chilaquiles",
            quantity: "2",
            catalog_object_id: "CAT-1",
            gross_sales_money: { amount: 2400, currency: "USD" },
          },
          { uid: "line-b", name: "  Horchata  ", quantity: "1" },
        ],
        returns: [
          {
            return_line_items: [{ source_line_item_uid: "line-a", name: "Chilaquiles", quantity: "1" }],
          },
        ],
      },
      { id: "skip-me" },
    ],
  });
  assert.equal(lines.length, 3);
  assert.equal(lines[0].itemName, "Chilaquiles");
  assert.equal(lines[0].quantity, 2);
  assert.equal(lines[0].grossCents, 2400);
  assert.equal(lines[1].itemName, "Horchata");
  assert.equal(lines[2].quantity, -1);
  assert.equal(lines[2].lineUid, "return-line-a");
});

test("a plate maps to several products and each location keeps its own usage", () => {
  const usage = usageByInventoryItem({
    maps: [
      { squareName: "Chilaquiles", itemId: "totopos", unitsPerSale: 1 },
      { squareName: "chilaquiles", itemId: "huevo", unitsPerSale: 2 },
      { squareName: "chilaquiles", itemId: "crema", unitsPerSale: 0.5 },
    ],
    lines: [
      { locationId: "glendale", phoenixDate: "2026-12-05", itemName: "Chilaquiles", quantity: 2 },
      { locationId: "avondale", phoenixDate: "2026-12-05", itemName: "chilaquiles", quantity: 5 },
      { locationId: "glendale", phoenixDate: "2026-12-05", itemName: "Agua", quantity: 4 },
    ],
  });
  const at = (locationId: string, itemId: string) =>
    usage.find((row) => row.locationId === locationId && row.itemId === itemId)?.quantity;
  assert.equal(at("glendale", "totopos"), 2);
  assert.equal(at("glendale", "huevo"), 4);
  assert.equal(at("glendale", "crema"), 1);
  assert.equal(at("avondale", "totopos"), 5);
  assert.equal(at("avondale", "huevo"), 10);
  assert.equal(at("avondale", "crema"), 2.5);
  assert.equal(usage.some((row) => row.itemId === "agua"), false);
  assert.equal(normalizeSquareName("  Chilaquiles   Verdes "), "chilaquiles verdes");
});
