import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getLocationScope } from "@/lib/scope";
import { isLocationId, locationIdsForScope } from "@/lib/location";
import { dict, platformName, relativeAgo, timeLabel } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { PageHeader } from "@/components/design/page-header";
import { Body, WhiteCard } from "@/components/design/c2";
import { LocationDot } from "@/components/ui";
import { MessageActions } from "@/components/message-actions";

export async function generateMetadata(): Promise<Metadata> {
  return { title: dict(await getLang()).messages.meta };
}

export default async function MessageDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const lang = await getLang();
  const t = dict(lang).messages;
  const scope = await getLocationScope();
  const ids = locationIdsForScope(scope);
  const message = await prisma.customerMessage.findUnique({ where: { id } });
  if (!message || !ids.includes(message.locationId as "glendale" | "avondale")) {
    notFound();
  }

  const flags: string[] = JSON.parse(message.sensitivityFlags || "[]");
  const place = isLocationId(message.locationId) ? message.locationId : "glendale";

  return (
    <>
      <PageHeader
        title={message.customerName}
        subtitle={`${platformName(lang, message.platform)} · ${relativeAgo(lang, message.receivedAt)}`}
        scope={scope}
      />
      <Body>
        <WhiteCard className="px-4 py-4">
          <div className="flex items-center justify-between gap-3">
            <LocationDot id={place} />
            <span className="text-[13px] text-muted">{message.language.toUpperCase()}</span>
          </div>
          <p className="mt-3 text-[13px] text-muted">{timeLabel(lang, message.receivedAt)}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {message.sensitive ? (
              <span className="rounded-full bg-danger-soft px-2.5 py-1 text-xs font-semibold text-danger">{t.sensitive}</span>
            ) : null}
            {message.requiresOwnerApproval ? (
              <span className="rounded-full bg-warn-soft px-2.5 py-1 text-xs font-semibold text-warn">{t.gate}</span>
            ) : null}
            <span className="rounded-full bg-paper px-2.5 py-1 text-xs font-semibold text-muted">{message.category}</span>
            {flags
              .filter((flag) => flag.replaceAll("_", " ") !== message.category)
              .map((flag) => (
                <span key={flag} className="rounded-full bg-paper px-2.5 py-1 text-xs font-semibold text-muted">
                  {flag.replaceAll("_", " ")}
                </span>
              ))}
          </div>
        </WhiteCard>

        <WhiteCard className="px-4 py-4">
          <p className="text-[13px] font-medium text-muted">{t.original}</p>
          <p className="mt-2 whitespace-pre-wrap text-[15px] leading-6">{message.body}</p>
        </WhiteCard>

        {message.status === "sent" && message.approvedReply ? (
          <WhiteCard className="bg-sage-soft px-4 py-4">
            <p className="text-[13px] font-semibold text-sage">{t.sent}</p>
            <p className="mt-2 whitespace-pre-wrap text-[15px] leading-6">{message.approvedReply}</p>
          </WhiteCard>
        ) : null}

        {message.status === "rejected" ? (
          <WhiteCard className="bg-danger-soft px-4 py-4">
            <p className="text-[13px] font-semibold text-danger">{t.rejected}</p>
            {message.ownerNote ? <p className="mt-2 text-sm">{message.ownerNote}</p> : null}
          </WhiteCard>
        ) : null}

        {message.status !== "sent" && message.status !== "rejected" ? (
          <WhiteCard className="px-4 py-4">
            <p className="text-[13px] font-medium text-muted">{t.draft}</p>
            <p className={`mt-2 rounded-[22px] px-3 py-2 text-sm ${message.requiresOwnerApproval ? "bg-warn-soft text-warn" : "text-muted"}`}>
              {message.requiresOwnerApproval ? t.gateBody : t.routine}
            </p>
            <MessageActions id={message.id} initialReply={message.draftReply ?? ""} lang={lang} />
          </WhiteCard>
        ) : null}
      </Body>
    </>
  );
}
