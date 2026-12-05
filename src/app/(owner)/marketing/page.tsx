import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { getLocationScope } from "@/lib/scope";
import { locationIdsForScope, isCombinedScope } from "@/lib/location";
import { moneyExact, number } from "@/lib/format";
import { dict, platformName, shortDate } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { RecordCard } from "@/components/design/record-card";
import { TopBar } from "@/components/top-bar";
import { Card, CombinedBadge, LocationDot } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  return { title: dict(await getLang()).marketing.meta };
}

export default async function MarketingPage() {
  const scope = await getLocationScope();
  const lang = await getLang();
  const t = dict(lang).marketing;
  const ids = locationIdsForScope(scope);
  const campaigns = await prisma.marketingCampaign.findMany({
    where: {
      OR: [{ locationId: { in: ids } }, { locationId: null }],
    },
    orderBy: { startDate: "desc" },
  });

  const scoped = campaigns.filter((campaign) => {
    if (campaign.locationId === null) return true;
    return ids.includes(campaign.locationId as "glendale" | "avondale");
  });
  const spend = scoped.filter((campaign) => campaign.locationId !== null).reduce((sum, campaign) => sum + campaign.spend, 0);

  return (
    <>
      <TopBar title={t.title} subtitle={t.subtitle} scope={scope} />
      <main className="grid gap-4 px-4 py-4 md:grid-cols-2 md:px-6">
        <Card className="md:col-span-2">
          {isCombinedScope(scope) ? <CombinedBadge lang={lang} /> : <LocationDot id={ids[0]} />}
          <p className="font-display mt-2 text-3xl font-extrabold tabular">{moneyExact(spend)}</p>
          <p className="text-sm text-muted">{t.spendNote}</p>
        </Card>
        {scoped.map((campaign) => (
          <RecordCard
            key={campaign.id}
            title={campaign.name}
            status={t.status(campaign.status)}
            statusTone={campaign.status === "active" ? "ok" : "muted"}
            kicker={campaign.locationId ? <LocationDot id={campaign.locationId} /> : <span>{t.brand}</span>}
            fields={[
              { label: t.channel, value: platformName(lang, campaign.channel) },
              {
                label: t.dates,
                value: `${shortDate(lang, campaign.startDate)}${campaign.endDate ? ` – ${shortDate(lang, campaign.endDate)}` : ""}`,
              },
              { label: t.spend, value: moneyExact(campaign.spend) },
              {
                label: t.reach,
                value: t.reachValue(
                  campaign.impressions != null ? number(campaign.impressions) : "—",
                  campaign.clicks != null ? number(campaign.clicks) : "—",
                ),
              },
            ]}
          >
            {campaign.notes ? <p className="text-sm leading-5 text-muted">{campaign.notes}</p> : null}
          </RecordCard>
        ))}
      </main>
    </>
  );
}
