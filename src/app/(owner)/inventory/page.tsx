import type { Metadata } from "next";
import { InventoryScreen } from "@/components/inventory-view";
import { dict } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import type { InventoryChipSelection } from "@/components/inventory-catalog";
import { getLocationScope } from "@/lib/scope";
import { teamInventoryConfigured } from "@/lib/team-inventory-client";
import { loadInventorySuggestions } from "@/lib/inventory-suggestion-load";
import { loadInventoryPage } from "@/lib/team-inventory-load";
import { refreshInventoryOnView } from "@/lib/team-inventory-sync";
import { parseInventoryChip } from "@/lib/team-inventory";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: dict(await getLang()).inventory.meta };
}

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, scope, lang] = await Promise.all([searchParams, getLocationScope(), getLang()]);
  await refreshInventoryOnView();
  const [data, suggestions] = await Promise.all([loadInventoryPage(scope), loadInventorySuggestions(scope)]);
  const chips: InventoryChipSelection = {
    glendale: parseInventoryChip(params.glendale),
    avondale: parseInventoryChip(params.avondale),
  };
  return (
    <InventoryScreen
      data={data}
      scope={scope}
      connected={teamInventoryConfigured()}
      chips={chips}
      lang={lang}
      suggestions={suggestions}
    />
  );
}
