import type { Metadata } from "next";
import { DeliveryPlatformPage } from "@/components/delivery-platform-page";
import { platformName } from "@/lib/i18n";
import { getLang } from "@/lib/lang";

export async function generateMetadata(): Promise<Metadata> {
  return { title: platformName(await getLang(), "ubereats") };
}

export default function UberEatsPage() {
  return <DeliveryPlatformPage platform="ubereats" />;
}
