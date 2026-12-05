import type { Metadata } from "next";
import Link from "next/link";
import { getLocationScope } from "@/lib/scope";
import { getLang } from "@/lib/lang";
import { dict, scopeName } from "@/lib/i18n";
import { phoenixToday } from "@/lib/dates";
import { isCombinedScope, LOCATIONS } from "@/lib/location";
import { money, number } from "@/lib/format";
import {
  campaignsForScope,
  campaignTotals,
  changeRatio,
  costPerResult,
  dailySeries,
  locationBreakdown,
  parseAdPeriod,
  platformBreakdown,
  previousPeriod,
  totalsFor,
} from "@/lib/ads";
import { loadAdCampaigns, loadLegacyCampaigns } from "@/lib/ads-store";
import { PageHeader } from "@/components/design/page-header";
import { Body, EmptyCard, Footnote, PanelTile, SectionTitle, delay } from "@/components/design/c2";
import { CountUp } from "@/components/design/count-up";
import {
  CampaignRow,
  Delta,
  LocationTag,
  PeriodTabs,
  PlatformCompare,
  ReadOnlyNote,
  SpendResultsChart,
  periodParams,
  periodText,
  query,
  unitCost,
} from "@/components/marketing/parts";

export async function generateMetadata(): Promise<Metadata> {
  return { title: dict(await getLang()).marketing.meta };
}

export const dynamic = "force-dynamic";

export default async function MarketingPage({
  searchParams,
}: {
  searchParams: Promise<{ p?: string; from?: string; to?: string }>;
}) {
  const params = await searchParams;
  const scope = await getLocationScope();
  const lang = await getLang();
  const t = dict(lang).marketing;
  const period = parseAdPeriod(params.p, params.from, params.to, phoenixToday());
  const prior = previousPeriod(period);
  const customOpen = params.p === "custom";
  const [all, legacy] = await Promise.all([
    loadAdCampaigns({ start: prior.start, end: period.end }),
    loadLegacyCampaigns(scope),
  ]);
  const list = campaignsForScope(all, scope);
  const combined = isCombinedScope(scope);
  const current = totalsFor(list, period);
  const before = totalsFor(list, prior);
  const cpr = costPerResult(current);
  const place = scopeName(lang, scope);
  const keepPeriod = periodParams(period);

  const header = (
    <PageHeader title={t.title} scope={scope} hideScopeNote>
      <PeriodTabs lang={lang} period={period} base="/marketing" customOpen={customOpen} />
      <p className="tabular -mt-1 text-[13px] text-panel-soft">
        {periodText(lang, period.start, period.end)} · {place}
      </p>
      {list.length > 0 ? (
        <>
          <div className="pt-1 text-center">
            <div className="text-sm text-panel-muted">
              {t.spend}
              {combined ? ` · ${t.combined}` : ""}
            </div>
            <div className="tabular mt-1 text-[52px] font-semibold leading-[1.1] tracking-[-0.03em]">
              <CountUp value={Math.round(current.spend)} format="money" />
            </div>
            <div className="mt-1 flex items-center justify-center gap-1.5 text-[13px] text-panel-muted">
              <Delta change={changeRatio(current.spend, before.spend)} better="neutral" lang={lang} onPanel />
              <span>{t.vsPrev}</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <PanelTile
              label={t.results}
              value={number(current.results)}
              note={<Delta change={changeRatio(current.results, before.results)} better="up" lang={lang} onPanel />}
              delayMs={80}
            />
            <PanelTile
              label={t.cpr}
              value={unitCost(cpr)}
              note={cpr == null ? undefined : <Delta change={changeRatio(cpr, costPerResult(before))} better="down" lang={lang} onPanel />}
              delayMs={120}
            />
            <PanelTile
              label={t.clicks}
              value={number(current.clicks)}
              note={<Delta change={changeRatio(current.clicks, before.clicks)} better="up" lang={lang} onPanel />}
              delayMs={160}
            />
            <PanelTile
              label={t.reachSum}
              value={number(current.reach)}
              note={<Delta change={changeRatio(current.reach, before.reach)} better="up" lang={lang} onPanel />}
              delayMs={200}
            />
          </div>
        </>
      ) : null}
    </PageHeader>
  );

  if (all.length === 0 || list.length === 0) {
    const none = all.length === 0;
    return (
      <>
        {header}
        <Body>
          <EmptyCard
            title={none ? t.emptyTitle : t.emptyScopeTitle(place)}
            body={none ? t.emptyBody : t.emptyScopeBody}
          />
          <Link href="/more/apps" className="c2-tap inline-flex items-center justify-center rounded-full border border-line bg-card text-sm font-semibold">
            {t.apps.title}
          </Link>
          <Legacy lang={lang} rows={legacy} />
          <ReadOnlyNote lang={lang} />
        </Body>
      </>
    );
  }

  const parts = combined ? locationBreakdown(all, period) : [];
  const ranked = list
    .map((campaign) => ({ campaign, totals: campaignTotals(campaign, period) }))
    .sort((a, b) => b.totals.spend - a.totals.spend);

  return (
    <>
      {header}
      <Body>
        {combined ? (
          <>
            <SectionTitle action={<span className="text-[13px] text-muted">{t.sumOfParts}</span>}>{t.byLocation}</SectionTitle>
            <ul className="rounded-[22px] bg-card px-4 py-1">
              {parts.map((part, index) => {
                const share = current.spend > 0 ? Math.round((part.totals.spend / current.spend) * 100) : null;
                return (
                  <li
                    key={part.locationId ?? "none"}
                    className="c2-rise flex min-h-[64px] items-center gap-3 border-b border-[#f0f0f0] py-3 last:border-b-0"
                    style={delay(index * 60)}
                  >
                    <span className="min-w-0 flex-1">
                      <LocationTag lang={lang} locationId={part.locationId} />
                      <span className="tabular mt-1 block text-[13px] text-muted">
                        {number(part.totals.results)} {t.resultsLower} · {unitCost(costPerResult(part.totals))} {t.each}
                        {part.locationId ? "" : ` · ${t.onlyAll}`}
                      </span>
                    </span>
                    <span className="tabular text-right">
                      <span className="block text-[15px] font-semibold">{money(part.totals.spend)}</span>
                      {share != null ? <span className="block text-xs text-muted">{share}%</span> : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        ) : null}

        <SectionTitle action={<span className="text-[13px] text-muted">{t.perDay}</span>}>{t.spendVsResults}</SectionTitle>
        <div className="rounded-[22px] bg-card px-4 py-4">
          <SpendResultsChart points={dailySeries(list, period)} lang={lang} />
        </div>

        <SectionTitle action={<span className="text-[13px] text-muted">{t.cpr}</span>}>{t.byPlatform}</SectionTitle>
        <PlatformCompare parts={platformBreakdown(list, period)} lang={lang} />

        <SectionTitle
          action={
            <Link href={query("/marketing/campaigns", keepPeriod)} className="inline-flex min-h-0 items-center text-sm font-semibold underline underline-offset-4">
              {t.seeAll(list.length)}
            </Link>
          }
        >
          {t.campaigns}
        </SectionTitle>
        <ul className="rounded-[22px] bg-card px-4 py-1">
          {ranked.slice(0, 3).map(({ campaign, totals }, index) => (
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

        <Footnote>
          {t.reachNote} {all.some((c) => c.isExample) ? t.exampleNote : ""} {t.moneyNote}
        </Footnote>
        <Legacy lang={lang} rows={legacy} />
        <ReadOnlyNote lang={lang} />
      </Body>
    </>
  );
}

function Legacy({
  lang,
  rows,
}: {
  lang: "es" | "en";
  rows: Awaited<ReturnType<typeof loadLegacyCampaigns>>;
}) {
  if (rows.length === 0) return null;
  const t = dict(lang).marketing;
  return (
    <>
      <SectionTitle>{t.legacy}</SectionTitle>
      <ul className="rounded-[22px] bg-card px-4 py-1">
        {rows.map((row) => (
          <li key={row.id} className="flex min-h-[56px] items-center gap-3 border-b border-[#f0f0f0] py-3 last:border-b-0">
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium">{row.name}</span>
              <span className="tabular block text-[13px] text-muted">
                {row.channel} · {row.locationId === "glendale" || row.locationId === "avondale" ? LOCATIONS[row.locationId].shortName : t.noLocation} ·{" "}
                {periodText(lang, row.startDate, row.endDate ?? row.startDate)}
              </span>
            </span>
            <span className="tabular font-semibold">{money(row.spend)}</span>
          </li>
        ))}
      </ul>
      <Footnote>{t.legacyNote}</Footnote>
    </>
  );
}
