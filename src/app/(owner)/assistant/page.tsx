import type { Metadata } from "next";
import { getLocationScope } from "@/lib/scope";
import { TopBar } from "@/components/top-bar";
import { AssistantChat } from "@/components/assistant-chat";
import { dict } from "@/lib/i18n";
import { getLang } from "@/lib/lang";

export async function generateMetadata(): Promise<Metadata> {
  return { title: dict(await getLang()).assistant.meta };
}

export default async function AssistantPage() {
  const scope = await getLocationScope();
  const lang = await getLang();
  const t = dict(lang).assistant;
  return (
    <>
      <TopBar title={t.title} subtitle={t.subtitle} scope={scope} />
      <AssistantChat scope={scope} suggestions={t.suggestions} lang={lang} />
    </>
  );
}
