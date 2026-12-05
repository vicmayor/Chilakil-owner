import Link from "next/link";
import { logoutAction } from "@/app/actions/auth";
import { FaceIdOffer } from "@/components/face-id-offer";
import { PageHeader } from "@/components/design/page-header";
import { Body, ListCard, ListRow, SectionTitle } from "@/components/design/c2";
import { LanguageSwitch, RefreshAppButton } from "@/components/more-controls";
import type { LocationScope } from "@/lib/location";
import { MODULES } from "@/lib/nav";
import { dict, type Lang } from "@/lib/i18n";

const SECTIONS: { key: "salesDelivery" | "books" | "kitchen" | "customers" | "team"; hrefs: string[] }[] = [
  { key: "salesDelivery", hrefs: ["/sales", "/doordash", "/ubereats", "/grubhub"] },
  { key: "books", hrefs: ["/accounting"] },
  { key: "kitchen", hrefs: ["/expenses", "/food-cost", "/inventory", "/menu"] },
  { key: "customers", hrefs: ["/messages", "/reviews", "/marketing"] },
  { key: "team", hrefs: ["/employees", "/assistant"] },
];

const CONNECTED_APPS: { name: string; connected: boolean }[] = [
  { name: "Square", connected: true },
  { name: "DoorDash", connected: true },
  { name: "Uber Eats", connected: true },
  { name: "Chilakil Team", connected: true },
  { name: "Grubhub", connected: false },
  { name: "Meta Ads", connected: false },
  { name: "Google Ads", connected: false },
  { name: "TikTok Ads", connected: false },
];

export function MoreScreen({
  name,
  scope,
  faceIdEnabled,
  lang,
  inboxCount,
}: {
  name: string;
  scope: LocationScope;
  faceIdEnabled: boolean;
  lang: Lang;
  inboxCount: number;
}) {
  const t = dict(lang).more;
  const byHref = new Map(MODULES.map((mod) => [mod.href, mod]));

  return (
    <>
      <PageHeader title={t.title} scope={scope} hideScope>
        <div className="flex items-center gap-3 rounded-[22px] bg-panel-2 px-4 py-3">
          <span
            aria-hidden
            className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-chile text-base font-semibold text-ink"
          >
            {initials(name)}
          </span>
          <div className="min-w-0">
            <p className="text-xs text-panel-muted">{t.owner}</p>
            <p className="truncate text-lg font-semibold leading-tight">{name}</p>
            <p className="text-[13px] text-panel-soft">{t.bothLocations}</p>
          </div>
        </div>
      </PageHeader>

      <Body>
        <LanguageSwitch lang={lang} />

        {SECTIONS.map((section) => (
          <section key={section.key} className="flex flex-col gap-3">
            <SectionTitle>{t[section.key]}</SectionTitle>
            <ListCard>
              {section.hrefs.map((href, index) => {
                const mod = byHref.get(href);
                if (!mod) return null;
                const Icon = mod.icon;
                return (
                  <ListRow
                    key={href}
                    index={index}
                    href={href}
                    chevron
                    leading={
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-paper">
                        <Icon size={20} strokeWidth={1.8} aria-hidden />
                      </span>
                    }
                    title={t.modules[href] ?? mod.label}
                    trailing={
                      href === "/messages" && inboxCount > 0 ? (
                        <span className="tabular rounded-full bg-chile px-2 py-0.5 text-xs font-semibold text-ink">
                          {inboxCount}
                        </span>
                      ) : undefined
                    }
                  />
                );
              })}
            </ListCard>
          </section>
        ))}

        <SectionTitle
          action={
            <Link href="/more/apps" className="inline-flex min-h-0 items-center text-sm text-muted">
              {dict(lang).marketing.apps.seeAll}
            </Link>
          }
        >
          {t.connected}
        </SectionTitle>
        <ListCard>
          {CONNECTED_APPS.map((app, index) => (
            <ListRow
              key={app.name}
              index={index}
              href="/more/apps"
              chevron
              minHeight={52}
              title={app.name}
              trailing={
                <span
                  className={`rounded-full px-2.5 py-[3px] text-xs font-semibold ${
                    app.connected ? "bg-sage-soft text-sage" : "bg-paper text-muted"
                  }`}
                >
                  {app.connected ? t.connectedYes : t.connectedNo}
                </span>
              }
            />
          ))}
        </ListCard>

        <div className="mt-2 flex flex-col gap-3">
          <FaceIdOffer enabled={faceIdEnabled} persist lang={lang} />
          <RefreshAppButton lang={lang} />
        </div>

        <form action={logoutAction} className="pb-2 pt-2">
          <button
            type="submit"
            className="flex w-full items-center justify-center rounded-full text-sm font-medium text-muted"
          >
            {t.signOut}
          </button>
        </form>
      </Body>
    </>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}
