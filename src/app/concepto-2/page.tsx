import { cookies } from "next/headers";
import { presentationSales } from "@/lib/presentation-data";
import { Geist } from "next/font/google";
import { requireSession } from "@/lib/auth";
import { getSalesView } from "@/lib/sales";
import { ConceptOwner } from "./view";

const geist = Geist({ subsets: ["latin"] });
export const dynamic = "force-dynamic";
export const metadata = { title: "Concepto 2 · Vista previa", robots: { index: false, follow: false } };

export default async function ConceptPage() {
  await requireSession();
  const presentation = (await cookies()).get("chilakil-presentation")?.value === "1";
  const language = (await cookies()).get("chilakil-language")?.value === "en" ? "en" : "es";
  const view = presentation ? presentationSales() : await getSalesView("all");
  return <div className={geist.className}><ConceptOwner view={view} presentation={presentation} initialLanguage={language} /></div>;
}
