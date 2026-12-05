import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, Plug } from "lucide-react";
import { getLocationScope } from "@/lib/scope";
import { getLang } from "@/lib/lang";
import { dict } from "@/lib/i18n";
import { adPlatformsPresent } from "@/lib/ads-store";
import { PageHeader } from "@/components/design/page-header";
import { Body, Footnote, SectionTitle, delay } from "@/components/design/c2";
import { ReadOnlyNote } from "@/components/marketing/parts";

export async function generateMetadata(): Promise<Metadata> {
  return { title: dict(await getLang()).marketing.apps.meta };
}

export const dynamic = "force-dynamic";

type State = "connected" | "notConnected" | "example";

const SALES_TEAM: { name: string; sub: string; state: State }[] = [
  { name: "Square", sub: "Glendale · Avondale", state: "connected" },
  { name: "DoorDash", sub: "Glendale · Avondale", state: "connected" },
  { name: "Uber Eats", sub: "Glendale · Avondale", state: "connected" },
  { name: "Chilakil Team", sub: "team", state: "connected" },
  { name: "Grubhub", sub: "Glendale · Avondale", state: "notConnected" },
];

export default async function ConnectedAppsPage() {
  const scope = await getLocationScope();
  const lang = await getLang();
  const t = dict(lang).marketing.apps;
  const present = await adPlatformsPresent();

  const ads: { name: string; sub: string; state: State; note: string }[] = [
    { name: "Meta Ads", sub: "Facebook · Instagram", state: "notConnected", note: present.meta === "data" ? t.metaSample : t.metaNote },
    { name: "Google Ads", sub: "Search · Maps", state: "example", note: t.laterNote },
    { name: "TikTok Ads", sub: "TikTok", state: "example", note: t.laterNote },
  ];

  return (
    <>
      <PageHeader
        title={t.title}
        subtitle={t.subtitle}
        scope={scope}
        hideScope
        actions={
          <Link href="/more" aria-label={dict(lang).marketing.back} className="c2-tap grid h-11 w-11 place-items-center rounded-full bg-panel-2 text-white">
            <ChevronLeft size={18} aria-hidden />
          </Link>
        }
      />
      <Body>
        <SectionTitle action={<span className="text-[13px] text-muted">{dict(lang).marketing.meta}</span>}>{t.ads}</SectionTitle>
        <ul className="rounded-[22px] bg-card px-4 py-1">
          {ads.map((app, index) => (
            <AppRow key={app.name} index={index} lang={lang} {...app} />
          ))}
        </ul>

        <div className="flex flex-col gap-2.5 rounded-[22px] bg-card px-4 py-4">
          <p className="text-[15px] font-semibold">{t.howTitle}</p>
          <p className="text-[13px] leading-5 text-muted">{t.howBody}</p>
          <button
            type="button"
            disabled
            aria-disabled="true"
            className="inline-flex cursor-not-allowed items-center justify-center gap-2 rounded-full border border-line text-sm font-semibold opacity-45"
          >
            <Plug size={16} aria-hidden />
            {t.connectMeta}
          </button>
        </div>

        <SectionTitle>{t.salesTeam}</SectionTitle>
        <ul className="rounded-[22px] bg-card px-4 py-1">
          {SALES_TEAM.map((app, index) => (
            <AppRow
              key={app.name}
              index={index}
              lang={lang}
              {...app}
              sub={app.sub === "team" ? (lang === "en" ? "Hours · inventory" : "Horas · inventario") : app.sub}
            />
          ))}
        </ul>

        <SectionTitle>{t.tagsTitle}</SectionTitle>
        <Footnote>{t.tagsBody}</Footnote>
        <ReadOnlyNote lang={lang} />
      </Body>
    </>
  );
}

function AppRow({
  name,
  sub,
  state,
  note,
  index,
  lang,
}: {
  name: string;
  sub: string;
  state: State;
  note?: string;
  index: number;
  lang: "es" | "en";
}) {
  const t = dict(lang).marketing.apps;
  const badge =
    state === "connected"
      ? ["bg-sage-soft text-sage", t.connected]
      : state === "example"
        ? ["bg-warn-soft text-warn", t.example]
        : ["bg-paper text-muted", t.notConnected];
  return (
    <li className="c2-rise flex min-h-[64px] items-center gap-3 border-b border-[#f0f0f0] py-3 last:border-b-0" style={delay(index * 50)}>
      <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-ink font-bold text-chile">
        {name.charAt(0)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium">{name}</span>
        <span className="block text-[13px] text-muted">{sub}</span>
        {note ? <span className="block text-[13px] text-muted">{note}</span> : null}
      </span>
      <span className={`shrink-0 rounded-full px-2.5 py-[3px] text-xs font-semibold ${badge[0]}`}>{badge[1]}</span>
    </li>
  );
}
