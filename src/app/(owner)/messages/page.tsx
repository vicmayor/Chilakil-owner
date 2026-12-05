import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { getLocationScope } from "@/lib/scope";
import { locationIdsForScope, LOCATIONS } from "@/lib/location";
import { dict, platformName, relativeAgo } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { PageHeader } from "@/components/design/page-header";
import { Body, EmptyCard, ListCard, ListRow, RoundBadge } from "@/components/design/c2";

export async function generateMetadata(): Promise<Metadata> {
  return { title: dict(await getLang()).messages.meta };
}

export default async function MessagesPage() {
  const lang = await getLang();
  const t = dict(lang).messages;
  const scope = await getLocationScope();
  const ids = locationIdsForScope(scope);
  const messages = await prisma.customerMessage.findMany({
    where: { locationId: { in: ids } },
    orderBy: { receivedAt: "desc" },
  });

  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} scope={scope} />
      <Body>
        {messages.length === 0 ? (
          <EmptyCard title={t.empty} body={t.emptyBody} />
        ) : (
          <ListCard>
            {messages.map((message, index) => {
              const pending = message.requiresOwnerApproval && message.status !== "sent" && message.status !== "rejected";
              return (
                <ListRow
                  key={message.id}
                  index={index}
                  href={`/messages/${message.id}`}
                  chevron
                  leading={<RoundBadge on={pending}>{initials(message.customerName)}</RoundBadge>}
                  title={message.customerName}
                  subtitle={`${LOCATIONS[message.locationId as "glendale" | "avondale"]?.shortName ?? message.locationId} · ${platformName(lang, message.platform)} · ${relativeAgo(lang, message.receivedAt)}`}
                  trailing={
                    <span
                      className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        pending ? "bg-chile text-ink" : "bg-paper text-muted"
                      }`}
                    >
                      {pending ? t.approval : t.status(message.status)}
                    </span>
                  }
                />
              );
            })}
          </ListCard>
        )}
      </Body>
    </>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return parts
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
}
