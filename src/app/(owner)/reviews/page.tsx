import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { getLocationScope } from "@/lib/scope";
import { isLocationId, locationIdsForScope, LOCATIONS } from "@/lib/location";
import { dict, platformName, relativeAgo } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { PageHeader } from "@/components/design/page-header";
import { Body, Dot, EmptyCard, ListCard, ListRow } from "@/components/design/c2";

export async function generateMetadata(): Promise<Metadata> {
  return { title: dict(await getLang()).reviews.meta };
}

export default async function ReviewsPage() {
  const lang = await getLang();
  const t = dict(lang).reviews;
  const scope = await getLocationScope();
  const ids = locationIdsForScope(scope);
  const reviews = await prisma.review.findMany({
    where: { locationId: { in: ids } },
    orderBy: { reviewedAt: "desc" },
  });

  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} scope={scope} />
      <Body>
        {reviews.length === 0 ? (
          <EmptyCard title={t.empty} />
        ) : (
          <ListCard>
            {reviews.map((review, index) => {
              const stars = `${"★".repeat(review.rating)}${"☆".repeat(Math.max(0, 5 - review.rating))}`;
              const place = isLocationId(review.locationId) ? LOCATIONS[review.locationId].shortName : review.locationId;
              return (
                <ListRow
                  key={review.id}
                  index={index}
                  minHeight={88}
                  leading={<Dot color={review.rating <= 2 ? "#C4321F" : "#1A7F37"} />}
                  title={`${review.author} · ${stars}`}
                  subtitle={`${place} · ${platformName(lang, review.platform)} · ${relativeAgo(lang, review.reviewedAt)} · ${review.responded ? t.repliedNote : t.needsNote}`}
                  trailing={
                    <span className="tabular text-[15px] font-semibold">{review.rating}</span>
                  }
                />
              );
            })}
          </ListCard>
        )}
        {reviews.some((review) => review.text) ? (
          <ul className="flex flex-col gap-3">
            {reviews.map((review) => (
              <li key={`${review.id}-body`} className="rounded-[22px] bg-card px-4 py-4">
                <p className="text-[15px] font-medium">{review.author}</p>
                <p className="mt-1 text-[15px] leading-6">{review.text}</p>
                {review.responseText ? <p className="mt-2 text-sm leading-5 text-muted">{review.responseText}</p> : null}
              </li>
            ))}
          </ul>
        ) : null}
      </Body>
    </>
  );
}
