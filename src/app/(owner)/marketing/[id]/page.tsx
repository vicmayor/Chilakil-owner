import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { getLocationScope } from "@/lib/scope";
import { getLang } from "@/lib/lang";
import { dict } from "@/lib/i18n";
import { phoenixToday } from "@/lib/dates";
import { money, number } from "@/lib/format";
import {
  AD_PLATFORM_NAMES,
  AD_RESULT_TYPES,
  campaignTotals,
  changeRatio,
  costPerResult,
  cpc,
  ctr,
  dailySeries,
  parseAdPeriod,
  previousPeriod,
} from "@/lib/ads";
import { loadAdCampaign } from "@/lib/ads-store";
import { PageHeader } from "@/components/design/page-header";
import { Body, EmptyCard, PanelTile, SectionTitle, delay } from "@/components/design/c2";
import {
  Delta,
  ExampleBadge,
  LocationTag,
  PeriodTabs,
  PlatformDot,
  ReadOnlyNote,
  SpendResultsChart,
  StatusBadge,
  periodParams,
  periodText,
  query,
  rate,
  unitCost,
} from "@/components/marketing/parts";

export async function generateMetadata(): Promise<Metadata> {
  const t = dict(await getLang()).marketing;
  return { title: `${t.campaign} · ${t.meta}` };
}

export const dynamic = "force-dynamic";

const SUB: Record<string, string> = { meta: "Facebook · Instagram", google: "Search · Maps", tiktok: "TikTok" };

export default async function CampaignPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ p?: string; from?: string; to?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const scope = await getLocationScope();
  const lang = await getLang();
  const t = dict(lang).marketing;
  const period = parseAdPeriod(sp.p, sp.from, sp.to, phoenixToday());
  const prior = previousPeriod(period);
  const campaign = await loadAdCampaign(id, { start: prior.start, end: period.end });
  const back = query("/marketing/campaigns", periodParams(period));

  const backLink = (
    <Link href={back} aria-label={t.back} className="c2-tap grid h-11 w-11 place-items-center rounded-full bg-panel-2 text-white">
      <ChevronLeft size={18} aria-hidden />
    </Link>
  );

  if (!campaign) {
    return (
      <>
        <PageHeader title={t.campaign} scope={scope} hideScope actions={backLink} />
        <Body>
          <EmptyCard title={t.notFound} />
        </Body>
      </>
    );
  }

  const now = campaignTotals(campaign, period);
  const before = campaignTotals(campaign, prior);
  const cpr = costPerResult(now);
  const clickCost = cpc(now);
  const clickRate = ctr(now);

  return (
    <>
      <PageHeader
        title={t.campaign}
        scope={scope}
        hideScope
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge lang={lang} status={campaign.status} onPanel />
            {backLink}
          </div>
        }
      >
        <div>
          <p className="text-[21px] font-semibold leading-tight">{campaign.name}</p>
          <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[13px] text-panel-soft">
            <PlatformDot platform={campaign.platform} onPanel />
            {AD_PLATFORM_NAMES[campaign.platform]} · {SUB[campaign.platform]}
            <LocationTag lang={lang} locationId={campaign.locationId} onPanel />
            {campaign.isExample ? <ExampleBadge lang={lang} onPanel /> : null}
          </p>
        </div>
        <PeriodTabs lang={lang} period={period} base={`/marketing/${campaign.id}`} customOpen={sp.p === "custom"} />
        <p className="tabular -mt-1 text-[13px] text-panel-soft">{periodText(lang, period.start, period.end)}</p>
        <div className="grid grid-cols-2 gap-2.5">
          <PanelTile
            label={t.spend}
            value={money(now.spend)}
            note={<Delta change={changeRatio(now.spend, before.spend)} better="neutral" lang={lang} onPanel />}
          />
          <PanelTile
            label={t.cpr}
            value={unitCost(cpr)}
            note={cpr == null ? undefined : <Delta change={changeRatio(cpr, costPerResult(before))} better="down" lang={lang} onPanel />}
            delayMs={60}
          />
        </div>
      </PageHeader>
      <Body>
        {campaign.status === "paused" ? (
          <p className="rounded-[18px] bg-warn-soft px-4 py-3 text-[13.5px] text-warn">{t.pausedNote(AD_PLATFORM_NAMES[campaign.platform])}</p>
        ) : null}

        <dl className="grid grid-cols-3 gap-x-2.5 gap-y-4 rounded-[22px] bg-card px-4 py-4">
          {[
            [t.impressions, number(now.impressions), null],
            [t.reach, number(now.reach), null],
            [t.clicks, number(now.clicks), <Delta key="c" change={changeRatio(now.clicks, before.clicks)} better="up" lang={lang} />],
            [t.ctr, rate(clickRate), null],
            [t.cpc, unitCost(clickCost), clickCost == null ? null : <Delta key="p" change={changeRatio(clickCost, cpc(before))} better="down" lang={lang} />],
            [t.results, number(now.results), <Delta key="r" change={changeRatio(now.results, before.results)} better="up" lang={lang} />],
          ].map(([label, value, change], index) => (
            <div key={String(label)} className="c2-rise flex flex-col gap-0.5" style={delay(index * 40)}>
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="tabular text-lg font-semibold">{value}</dd>
              {change ? <dd>{change}</dd> : null}
            </div>
          ))}
        </dl>

        <SectionTitle action={<span className="text-[13px] text-muted">{t.byType}</span>}>{t.results}</SectionTitle>
        <ul className="rounded-[22px] bg-card px-4 py-1">
          {AD_RESULT_TYPES.filter((type) => now[type] > 0 || type === campaign.objective).map((type, index) => (
            <li
              key={type}
              className="c2-rise flex min-h-[56px] items-center gap-3 border-b border-[#f0f0f0] py-3 last:border-b-0"
              style={delay(index * 50)}
            >
              <span className="flex-1 text-[15px]">
                {t[type]}
                {type === campaign.objective ? (
                  <span className="ml-2 rounded-full bg-chile px-2 py-[2px] text-[11px] font-semibold text-ink">{t.goal}</span>
                ) : null}
              </span>
              <span className="tabular text-right">
                <span className="block text-[15px] font-semibold">{number(now[type])}</span>
                <span className="block text-xs text-muted">
                  {now.results > 0 ? `${Math.round((now[type] / now.results) * 100)}% ${t.ofTotal}` : "—"}
                </span>
              </span>
            </li>
          ))}
        </ul>

        <SectionTitle action={<span className="text-[13px] text-muted">{t.perDay}</span>}>{t.spendVsResults}</SectionTitle>
        <div className="rounded-[22px] bg-card px-4 py-4">
          <SpendResultsChart points={dailySeries([campaign], period)} lang={lang} />
        </div>

        <div className="tabular flex flex-col gap-1.5 rounded-[22px] bg-card px-4 py-4 text-[13px]">
          <span className="text-xs text-muted">{t.howCalculated}</span>
          <span>
            {t.ctr} = {number(now.clicks)} ÷ {number(now.impressions)} = {rate(clickRate)}
          </span>
          <span>
            {t.cpc} = {money(now.spend)} ÷ {number(now.clicks)} = {unitCost(clickCost)}
          </span>
          <span>
            {t.cpr} = {money(now.spend)} ÷ {number(now.results)} = {unitCost(cpr)}
          </span>
        </div>

        <ReadOnlyNote lang={lang} />
      </Body>
    </>
  );
}
