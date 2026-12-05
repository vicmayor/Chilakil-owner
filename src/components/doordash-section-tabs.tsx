import { Bike, Tags } from "lucide-react";
import { SectionTabs } from "@/components/design/section-tabs";
import { dict } from "@/lib/i18n";
import { getLang } from "@/lib/lang";

export async function DoorDashSectionTabs({ active }: { active: "overview" | "pricing" }) {
  const lang = await getLang();
  const t = dict(lang).delivery;
  return (
    <div className="px-4 pt-3 md:px-6">
      <SectionTabs
        ariaLabel={t.sections}
        tabs={[
          { id: "overview", href: "/doordash", label: t.overview, icon: Bike, active: active === "overview" },
          {
            id: "pricing",
            href: "/doordash?view=pricing",
            label: t.pricing,
            icon: Tags,
            active: active === "pricing",
          },
        ]}
      />
    </div>
  );
}
