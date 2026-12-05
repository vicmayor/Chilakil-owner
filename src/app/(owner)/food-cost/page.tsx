import { prisma } from "@/lib/db";
import { getLocationScope } from "@/lib/scope";
import { locationIdsForScope, isCombinedScope, isLocationId } from "@/lib/location";
import { phoenixToday } from "@/lib/dates";
import type { Metadata } from "next";
import { moneyExact, pct } from "@/lib/format";
import { pricedRecipeCost, type LineKind } from "@/lib/food-cost";
import { getDashboardData } from "@/lib/metrics";
import { dict, placeTitle } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { TopBar } from "@/components/top-bar";
import { Card, CombinedBadge, LocationDot } from "@/components/ui";
import { FoodCostSimulator, type SimulatorLocation } from "@/components/food-cost-simulator";

export async function generateMetadata(): Promise<Metadata> {
  return { title: dict(await getLang()).food.meta };
}

function asKind(value: string): LineKind {
  if (value === "average_protein" || value === "packaging") return value;
  return "component";
}

export default async function FoodCostPage() {
  const scope = await getLocationScope();
  const lang = await getLang();
  const t = dict(lang).food;
  const ids = locationIdsForScope(scope);
  const [data, items, ingredients, profiles] = await Promise.all([
    getDashboardData(scope),
    prisma.menuItem.findMany({
      where: { locationId: { in: ids }, active: true },
      include: {
        recipe: {
          include: {
            ingredients: { include: { ingredient: true }, orderBy: { sortOrder: "asc" } },
          },
        },
      },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.ingredient.findMany({
      where: { locationId: { in: ids }, sourceKey: { startsWith: "workbook:" } },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.foodCostProfile.findMany({ where: { locationId: { in: ids } } }),
  ]);

  const kitchens: SimulatorLocation[] = [];
  for (const id of ids) {
    if (!isLocationId(id)) continue;
    const profile = profiles.find((row) => row.locationId === id);
    const locationIngredients = ingredients.filter((row) => row.locationId === id && row.sourceKey);
    const locationItems = items.filter((row) => row.locationId === id && row.sourceKey && row.recipe?.sourceKey);
    if (!profile || locationIngredients.length === 0) continue;
    kitchens.push({
      locationId: id,
      targetFoodCostPct: profile.targetFoodCostPct,
      caveat: profile.caveat,
      ingredients: locationIngredients.map((row) => ({
        id: row.id,
        sourceKey: row.sourceKey ?? "",
        sortOrder: row.sortOrder,
        name: row.name,
        vendor: row.vendor,
        purchaseQty: row.purchaseQty,
        unit: row.unit,
        purchaseCost: row.purchaseCost,
        yieldPct: row.yieldPct,
        costPerUnit: row.costPerUnit,
        notes: row.notes,
        addonPrice: row.addonPrice,
        portionQty: row.portionQty,
        isStandardTopping: row.isStandardTopping,
      })),
      items: locationItems.map((item) => ({
        id: item.id,
        sourceKey: item.sourceKey ?? "",
        recipeKey: item.recipe?.sourceKey ?? "",
        sortOrder: item.sortOrder,
        name: item.name,
        category: item.category,
        price: item.price,
        packagingCost: item.recipe?.packagingCost ?? 0,
        standardToppings: item.recipe?.standardToppings ?? false,
        notes: item.recipe?.notes ?? null,
        lines: (item.recipe?.ingredients ?? []).map((line) => ({
          ingredientKey: line.ingredient.sourceKey ?? line.ingredientId,
          quantity: line.quantity,
          unit: line.ingredient.unit,
          sheetUnitCost: line.sheetUnitCost,
          notes: line.notes,
          kind: asKind(line.kind),
          sortOrder: line.sortOrder,
        })),
      })),
    });
  }

  const otherItems = items.filter((item) => !item.sourceKey);

  return (
    <>
      <TopBar
        title={t.title}
        subtitle={t.subtitle(phoenixToday())}
        scope={scope}
      />
      <main className="space-y-4 px-4 py-4 md:px-6">
        {isCombinedScope(scope) && data.combined ? (
          <Card>
            <CombinedBadge lang={lang} />
            <p className="font-display mt-2 text-3xl font-extrabold tabular">
              {moneyExact(data.combined.foodCost)}
            </p>
            <p className="text-sm text-muted">{t.combinedOfGross(pct(data.combined.foodCostPct))}</p>
          </Card>
        ) : null}

        {data.locations.map((loc) => (
          <Card key={loc.locationId}>
            <LocationDot id={loc.locationId} />
            <p className="font-display mt-2 text-3xl font-extrabold tabular">{moneyExact(loc.foodCost)}</p>
            <p className="text-sm text-muted">
              {t.theoretical(pct(loc.foodCostPct), pct(loc.targetFoodCostPct))}
            </p>
            <p className="mt-1 text-sm">{t.actual(moneyExact(loc.actualFoodPurchases))}</p>
          </Card>
        ))}

        {kitchens.length === 0 ? (
          <Card>
            <h2 className="text-sm font-semibold">{t.missingTitle}</h2>
            <p className="mt-1 text-sm text-muted">{t.missingBody}</p>
          </Card>
        ) : (
          <FoodCostSimulator key={ids.join("-")} locations={kitchens} lang={lang} />
        )}

        {ids.map((id) => {
          const rows = otherItems
            .filter((item) => item.locationId === id)
            .map((item) => {
              const cost = item.recipe
                ? pricedRecipeCost(
                    item.recipe.ingredients.map((line) => ({
                      quantity: line.quantity,
                      sheetUnitCost: line.sheetUnitCost,
                      catalogUnitCost: line.ingredient.costPerUnit,
                    })),
                    item.recipe.packagingCost,
                  )
                : null;
              const foodPct = item.price != null && item.price > 0 && cost != null ? cost / item.price : null;
              return { item, cost, foodPct };
            })
            .sort((a, b) => (b.foodPct ?? -1) - (a.foodPct ?? -1));
          if (rows.length === 0) return null;
          return (
            <Card key={id}>
              <h2 className="text-sm font-semibold">
                <LocationDot id={id} /> {t.other(isLocationId(id) ? placeTitle(lang, id) : id)}
              </h2>
              <ul className="mt-2 divide-y divide-line">
                {rows.map(({ item, cost, foodPct }) => (
                  <li key={item.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="text-sm font-medium">{item.name}</p>
                      <p className="text-xs text-muted">
                        {t.sellRecipe(
                          item.price == null ? "—" : moneyExact(item.price),
                          cost == null ? "—" : moneyExact(cost),
                        )}
                      </p>
                    </div>
                    <p
                      className={`tabular text-sm font-semibold ${foodPct != null && foodPct > 0.32 ? "text-warn" : "text-sage"}`}
                    >
                      {foodPct == null ? "—" : pct(foodPct)}
                    </p>
                  </li>
                ))}
              </ul>
            </Card>
          );
        })}
      </main>
    </>
  );
}
