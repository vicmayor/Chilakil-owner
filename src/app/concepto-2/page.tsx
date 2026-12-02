import { loadEmployeeHoursView } from "@/lib/employee-hours";
import { FoodCostPreview } from "./food-cost-preview";
import { cookies } from "next/headers";
import { presentationSales } from "@/lib/presentation-data";
import { Geist } from "next/font/google";
import { requireSession } from "@/lib/auth";
import { getSalesView } from "@/lib/sales";
import { ConceptOwner } from "./view";

const geist = Geist({ subsets: ["latin"] });
export const dynamic = "force-dynamic";
export const metadata = { title: "Concepto 2 · Vista previa", robots: { index: false, follow: false } };

export default async function ConceptPage({ searchParams }: PageProps<"/concepto-2">) {
  await requireSession();
  const presentation = (await cookies()).get("chilakil-presentation")?.value === "1";
  const language = (await cookies()).get("chilakil-language")?.value === "en" ? "en" : "es";
  if ((await searchParams).vista === "food-cost") {
    return <div className={geist.className}><FoodCostPreview language={language} /></div>;
  }
  const [view, hours] = presentation
    ? [presentationSales(), null] as const
    : await Promise.all([
        getSalesView("all"),
        loadEmployeeHoursView("all").then(({ periods, latestSyncedAt, lastError }) => ({
          latestSyncedAt,
          stale: Boolean(lastError),
          periods: periods.map(period => ({
            start: period.periodStart,
            end: period.periodEnd,
            locations: period.locations.map(block => ({
              id: block.locationId,
              hours: block.hours,
              estimate: block.grossPayEstimate,
              employees: block.employees.map(person => ({
                id: person.employeeId,
                name: person.employeeName,
                hours: person.hours,
                open: person.openShifts.length,
              })),
            })),
          })),
        })).catch(() => null),
      ]);
  return <div className={geist.className}><ConceptOwner view={view} presentation={presentation} initialLanguage={language} hours={hours} /></div>;
}
