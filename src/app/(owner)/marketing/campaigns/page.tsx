import type { Metadata } from "next";
import { getLocationScope } from "@/lib/scope";
import { getLang } from "@/lib/lang";
import { dict, scopeName } from "@/lib/i18n";
import { phoenixToday } from "@/lib/dates";
import { AD_PLATFORM_NAMES, AD_PLATFORMS, campaignsForScope, campaignTotals, isAdPlatform, parseAdPeriod } from "@/lib/ads";
import { loadAdCampaigns } from "@/lib/ads-store";
import { PageHeader } from "@/components/design/page-header";
import { Body, EmptyCard, Footnote } from "@/components/design/c2";
import { CampaignRow, Chip, Chips, PeriodTabs, ReadOnlyNote, periodParams, periodText, query } from "@/components/marketing/parts";

export async function generateMetadata(): Promise<Metadata> {
  const t = dict(await getLang()).marketing;
  return { title: `${t.campaigns} · ${t.meta}` };
}

export const dynamic = "force-dynamic";

export default async function CampaignsPage({
  searchParams,
}: {
  searchParams: Promise<{ p?: string; from?: string; to?: string; status?: string; platform?: string }>;
}) {
  const params = await searchParams;
  const scope = await getLocationScope();
  const lang = await getLang();
  const t = dict(lang).marketing;
  const period = parseAdPeriod(params.p, params.from, params.to, phoenixToday());
  const status = params.status === "active" || params.status === "paused" ? params.status : undefined;
  const platform = params.platform && isAdPlatform(params.platform) ? params.platform : undefined;
  const keepPeriod = periodParams(period);
  const all = await loadAdCampaigns(period);
  const list = campaignsForScope(all, scope)
    .filter((c) => (status ? c.status === status : true) && (platform ? c.platform === platform : true))
    .map((campaign) => ({ campaign, totals: campaignTotals(campaign, period) }))
    .sort((a, b) => b.totals.spend - a.totals.spend);
  const here = (next: Record<string, string | undefined>) =>
    query("/marketing/campaigns", { ...keepPeriod, status, platform, ...next });

  return (
    <>
      <PageHeader title={t.campaigns} scope={scope} hideScopeNote>
        <PeriodTabs
          lang={lang}
          period={period}
          base="/marketing/campaigns"
          keep={{ status, platform }}
          customOpen={params.p === "custom"}
        />
        <p className="tabular -mt-1 text-[13px] text-panel-soft">
          {periodText(lang, period.start, period.end)} · {scopeName(lang, scope)}
        </p>
      </PageHeader>
      <Body>
        <Chips label={t.filterStatus}>
          <Chip href={here({ status: undefined })} on={!status}>{t.all}</Chip>
          <Chip href={here({ status: "active" })} on={status === "active"}>{t.active}</Chip>
          <Chip href={here({ status: "paused" })} on={status === "paused"}>{t.paused}</Chip>
        </Chips>
        <Chips label={t.filterPlatform}>
          <Chip href={here({ platform: undefined })} on={!platform}>{t.allPlatforms}</Chip>
          {AD_PLATFORMS.map((p) => (
            <Chip key={p} href={here({ platform: p })} on={platform === p}>
              {AD_PLATFORM_NAMES[p]}
            </Chip>
          ))}
        </Chips>
        {list.length === 0 ? (
          <EmptyCard title={all.length === 0 ? t.emptyTitle : t.emptyFilter} body={all.length === 0 ? t.emptyBody : undefined} />
        ) : (
          <ul className="rounded-[22px] bg-card px-4 py-1">
            {list.map(({ campaign, totals }, index) => (
              <CampaignRow
                key={campaign.id}
                campaign={campaign}
                totals={totals}
                lang={lang}
                index={index}
                href={query(`/marketing/${campaign.id}`, keepPeriod)}
              />
            ))}
          </ul>
        )}
        <Footnote>
          {t.listNote} {scope === "all" ? t.listScopeAll : t.listScopeOne(scopeName(lang, scope))}
        </Footnote>
        <ReadOnlyNote lang={lang} />
      </Body>
    </>
  );
}
