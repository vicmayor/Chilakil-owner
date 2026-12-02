import { buildSalesView, type SalesRecord } from "./sales-view";
import { phoenixToday, shiftIsoDate } from "./dates";

/** Synthetic records only. Never accepts or transforms the owner's records. */
export function presentationSales(today = phoenixToday()) {
  const records: SalesRecord[] = [];
  for (const [locationIndex, locationId] of (["glendale", "avondale"] as const).entries()) {
    for (let i = 0; i < 14; i++) {
      const orders = 60 + locationIndex * 13 + (i * 7) % 31;
      const gross = orders * 20;
      records.push({ locationId, date: shiftIsoDate(today, -i), grossSales: gross,
        netSales: gross - 20, discounts: 20, refunds: 0, tips: 55, tax: 100,
        orderCount: orders, averageTicket: 20, inStoreGross: gross, inStoreOrders: orders,
        doorDashGross: 0, doorDashOrders: 0, uberEatsGross: 0, uberEatsOrders: 0,
        grubhubGross: 0, grubhubOrders: 0, newCustomers: 12, returningCustomers: 28,
        identifiedCustomers: 40, source: "sample", importedAt: `${today}T12:00:00.000Z` });
    }
  }
  return buildSalesView(records, ["glendale", "avondale"], today);
}
