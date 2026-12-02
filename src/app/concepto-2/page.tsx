import { Geist } from "next/font/google";
import { requireSession } from "@/lib/auth";
import { getSalesView } from "@/lib/sales";
import { ConceptOwner } from "./view";

const geist = Geist({ subsets: ["latin"] });
export const dynamic = "force-dynamic";
export const metadata = { title: "Concepto 2 · Vista previa", robots: { index: false, follow: false } };

export default async function ConceptPage() {
  await requireSession();
  const view = await getSalesView("all");
  return <div className={geist.className}><ConceptOwner view={view} /></div>;
}
