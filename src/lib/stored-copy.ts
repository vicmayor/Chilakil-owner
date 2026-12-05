import type { Lang } from "@/lib/i18n";

/**
 * Known English copy that lives in the database (pricing reports, workbook
 * caveats). Spanish is a full translation. Unknown text is shown as stored.
 */
const ES: Record<string, string> = {
  "The current ingredient costs do not yet include every possible cost such as cotija, card fees, waste, or other operating expenses.":
    "Los costos de ingredientes todavía no incluyen todo: cotija, comisiones de tarjeta, merma u otros gastos de operación.",
  "9 of 10 items keep less than in-store after ~30% commission, plus 1 needs review.":
    "9 de 10 productos dejan menos que en el local después de ~30% de comisión, y 1 hay que revisarlo.",
  "5 of 5 items keep less than in-store after ~30% commission.":
    "5 de 5 productos dejan menos que en el local después de ~30% de comisión.",
  "Right now, 9 of your 10 DoorDash items leave you with less money than selling the same item in-store, after DoorDash's ~30% commission; the 10th (OG Breakfast Burrito) also loses money but needs a quick check on which in-store item it matches. The biggest gap is the Chilakil Burrito: same $12.00 price on both, so you keep only $8.40 per DoorDash sale (-$3.60 vs in-store). Your #1 item, Chilaquiles, keeps $10.50 vs $12.00 in-store (-$1.50 each). The recommended prices below bring every item back to at least what you'd get at the counter.":
    "Hoy, 9 de tus 10 productos en DoorDash te dejan menos que venderlos en el local, después de la comisión de ~30%. El décimo (OG Breakfast Burrito) también pierde, pero hay que confirmar con qué producto del local se compara. La diferencia más grande es el Chilakil Burrito: el mismo precio de $12.00, así que te quedan $8.40 por venta en DoorDash (−$3.60 contra el local). Tu producto #1, Chilaquiles, deja $10.50 contra $12.00 en el local (−$1.50 cada uno). Los precios recomendados de abajo devuelven cada producto al menos a lo que te quedaría en el mostrador.",
  "Right now, all 5 of your 5 DoorDash items leave you with less money than selling the same item at the trailer, after DoorDash's ~30% commission. The biggest gap is the Chilakil Burrito: same $12.00 price on both, so you keep only $8.40 per DoorDash sale (-$3.60 vs in-store). Your #1 item, Chilaquiles, keeps $10.50 vs $12.00 in-store (-$1.50 each). The recommended prices below bring every item back to at least what you'd get at the window.":
    "Hoy, los 5 productos de DoorDash te dejan menos que venderlos en el trailer, después de la comisión de ~30%. La diferencia más grande es el Chilakil Burrito: el mismo precio de $12.00, así que te quedan $8.40 por venta en DoorDash (−$3.60 contra el local). Tu producto #1, Chilaquiles, deja $10.50 contra $12.00 en el local (−$1.50 cada uno). Los precios recomendados de abajo devuelven cada producto al menos a lo que te quedaría en la ventana.",
  "Commission: Glendale's actual commission measured earlier was about 29.4% on delivery, plus 6% on pickup orders. This report uses 30% for simplicity.":
    "Comisión: la comisión real de Glendale, medida antes, fue cerca de 29.4% en delivery y 6% en pickup. Este reporte usa 30% para simplificar.",
  "Commission: Avondale's rate has not been verified; 30% is assumed, per Victor. (Glendale measured about 29.4% on delivery plus 6% on pickup.)":
    "Comisión: la tarifa de Avondale no está verificada; se asume 30%, según Victor. (En Glendale se midió cerca de 29.4% en delivery más 6% en pickup.)",
  "Not true profit: food cost is not included. These numbers compare what you keep with an in-store sale. Card fees and tax are also excluded.":
    "No es utilidad real: no incluye el costo de comida. Estas cifras comparan lo que te queda contra una venta en el local. Tampoco incluyen comisión de tarjeta ni impuesto.",
  "vs in-store = what you keep after 30% minus the in-store price. Break-even = in-store price divided by 0.70. Recommended = break-even rounded up to the next $X.49 or $X.99. Prices are the base item only; add-ons are separate.":
    "Contra el local = lo que te queda después del 30% menos el precio en el local. Punto de equilibrio = precio en el local dividido entre 0.70. Recomendado = ese punto redondeado hacia arriba al siguiente $X.49 o $X.99. Los precios son solo del producto base; los extras van aparte.",
  'On DoorDash the Chilakil Concha "Keto Proteins" list shows Chorizo, Chicken and 1 egg as free and 2 eggs as +$1 (Asada/Al Pastor +$3, Beans +$2, Shrimp +$4). In-store, a few one-off charges differed (Asada/Al Pastor $2 on Keto Chilaquiles, 2 Fried Eggs $3 on Torta, Asada $0 on Concha). NEEDS REVIEW before changing those lists.':
    "En DoorDash, la lista “Keto Proteins” de la Chilakil Concha muestra chorizo, pollo y 1 huevo gratis, y 2 huevos a +$1 (asada/al pastor +$3, frijoles +$2, camarón +$4). En el local, algunos cargos sueltos fueron distintos (asada/al pastor $2 en Keto Chilaquiles, 2 huevos fritos $3 en la torta, asada $0 en la concha). HAY QUE REVISARLO antes de cambiar esas listas.",
  'Salsas, toppings and soda flavors are free on DoorDash (as in-store). Trio Meat is offered under "Extra Protein" lists but not under "1st Protein Addition".':
    "Salsas, toppings y sabores de soda son gratis en DoorDash (igual que en el local). Trio Meat aparece en las listas de “Extra Protein”, no en “1st Protein Addition”.",
  "Chilaquiles is your #1 item – 547 sold in-store in the last 30 days. Next among items also on DoorDash: Chilakil Burrito 48, OG Breakfast Burrito 47, Morning Breakfast Box | Kids Menu 26, Mini Chilaquiles Box | Kids Menu 23. These are in-store counts, shown only to tell you which items matter most; DoorDash item counts were not available, so no monthly or yearly loss is estimated.":
    "Chilaquiles es tu producto #1: 547 vendidos en el local en los últimos 30 días. Después, entre los que también están en DoorDash: Chilakil Burrito 48, OG Breakfast Burrito 47, Morning Breakfast Box | Kids Menu 26, Mini Chilaquiles Box | Kids Menu 23. Son conteos del local, solo para ver qué pesa más. No había conteos por producto de DoorDash, así que no se estima pérdida mensual ni anual.",
  "Chilaquiles is your #1 item – 1,270 sold in-store in the last 30 days. Next among items also on DoorDash: Soda 211, Chilakil Burrito 59, Chilakil Torta 35, Keto Chilaquiles 7. These are in-store counts, shown only to tell you which items matter most; DoorDash item counts were not available, so no monthly or yearly loss is estimated.":
    "Chilaquiles es tu producto #1: 1,270 vendidos en el local en los últimos 30 días. Después, entre los que también están en DoorDash: Soda 211, Chilakil Burrito 59, Chilakil Torta 35, Keto Chilaquiles 7. Son conteos del local, solo para ver qué pesa más. No había conteos por producto de DoorDash, así que no se estima pérdida mensual ni anual.",
  "Every 10 DoorDash Chilaquiles orders at the current price = $15.00 less than 10 in-store sales (10 × $10.50 kept vs 10 × $12.00; base price only, before add-ons).":
    "Cada 10 pedidos de Chilaquiles en DoorDash al precio actual = $15.00 menos que 10 ventas en el local (10 × $10.50 que te quedan contra 10 × $12.00; solo precio base, sin extras).",
  'DoorDash "Menu pricing" page shows no in-store menu uploaded and current markup "--" (its per-item "in-store" fields just repeat the DoorDash prices, e.g. Chilaquiles $15, not the $12 Square price). DoorDash may offer a 0% markup program; we previously advised against accepting 0% markup because of the ~30% commission.':
    "La página “Menu pricing” de DoorDash no tiene menú del local cargado y el markup sale “--” (el campo “in-store” de cada producto solo repite el precio de DoorDash, por ejemplo Chilaquiles $15, no los $12 de Square). DoorDash puede ofrecer un programa de markup 0%; antes se recomendó no aceptarlo por la comisión de ~30%.",
  "Torta data entry: DoorDash's menu-pricing page shows the Chilakil Torta's in-store price as $0.00, while Square charges $9. Please check that entry.":
    "Captura de la torta: la página de precios de DoorDash muestra el precio en el local de la Chilakil Torta como $0.00, y Square cobra $9. Hay que revisar esa captura.",
  "In-store prices come from actual Square sales Sep 6 – Oct 6, 2026 (the Square catalog wasn't readable). Any item that didn't sell in that window isn't shown.":
    "Los precios del local salen de ventas reales de Square del 6 sep al 6 oct de 2026 (el catálogo de Square no se pudo leer). Lo que no se vendió en esas fechas no aparece.",
  "Gansito changed from $2 to $1 in-store (Square shows $2 only on Sep 6–8 sales); $1 is used. Gansito is not on the DoorDash menu.":
    "El Gansito pasó de $2 a $1 en el local (Square muestra $2 solo en ventas del 6 al 8 de sep); se usa $1. El Gansito no está en el menú de DoorDash.",
  "Sold in-store but not on DoorDash: Agua Fresca | Cultura Mia, BOING!, Chilakil Fries, Chilakiles Combo, Chocolate Milk, Chorizo Breakfast Burrito, Coffee, Gansito, Kids Milk, OG Breakfast Burrito Combo, Soda Can, water bottle.":
    "Se vende en el local y no está en DoorDash: Agua Fresca | Cultura Mia, BOING!, Chilakil Fries, Chilakiles Combo, Chocolate Milk, Chorizo Breakfast Burrito, Coffee, Gansito, Kids Milk, OG Breakfast Burrito Combo, Soda Can, water bottle.",
  "Customers may order less at a higher price. Consider phasing increases on the top sellers (e.g. Chilaquiles) and watching DoorDash order counts for 2–4 weeks.":
    "A un precio más alto puede bajar el pedido. Conviene subir de a poco los que más se venden (por ejemplo Chilaquiles) y ver los pedidos de DoorDash durante 2 a 4 semanas.",
  "DD $14.99 equals the in-store OG Breakfast Burrito COMBO price ($14.99). If DD item = combo, break-even is $21.41 (rec. $21.49).":
    "Los $14.99 de DoorDash son el precio del combo OG Breakfast Burrito en el local ($14.99). Si el producto de DoorDash es el combo, el equilibrio es $21.41 (recomendado $21.49).",
  "DoorDash's pricing page lists this item's in-store price as $0.00; Square charges $9.":
    "La página de precios de DoorDash lista el precio en el local de este producto como $0.00; Square cobra $9.",
  "Chilakil To Go – Glendale Restaurant – DoorDash vs In-Store Pricing":
    "Chilakil To Go – Restaurante Glendale – DoorDash contra el local",
  "Chilakil To Go – Avondale Food Trailer – DoorDash vs In-Store Pricing":
    "Chilakil To Go – Trailer Avondale – DoorDash contra el local",
};

export function localizeStored(lang: Lang, text: string | null | undefined): string {
  if (!text) return "";
  if (lang === "en") return text;
  return ES[text] ?? text;
}
