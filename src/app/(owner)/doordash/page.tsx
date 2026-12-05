import type { Metadata } from "next";
import { DeliveryPlatformPage } from "@/components/delivery-platform-page";
import { DoorDashPricingView } from "@/components/doordash-pricing-view";
import { DoorDashSectionTabs } from "@/components/doordash-section-tabs";
import { platformName } from "@/lib/i18n";
import { getLang } from "@/lib/lang";

export async function generateMetadata(): Promise<Metadata> {
  return { title: platformName(await getLang(), "doordash") };
}

export default async function DoorDashPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string | string[] }>;
}) {
  const params = await searchParams;
  const raw = params.view;
  const view = (Array.isArray(raw) ? raw[0] : raw) === "pricing" ? "pricing" : "overview";
  const tabs = <DoorDashSectionTabs active={view} />;

  if (view === "pricing") {
    return <DoorDashPricingView tabs={tabs} />;
  }

  return <DeliveryPlatformPage platform="doordash" belowHeader={tabs} />;
}
