import type { ReactNode } from "react";
import { requireSession } from "@/lib/auth";
import { getLocationScope } from "@/lib/scope";
import { prisma } from "@/lib/db";
import { locationIdsForScope } from "@/lib/location";
import { getLang } from "@/lib/lang";
import { BottomNav } from "@/components/bottom-nav";
import { DesktopNav } from "@/components/desktop-nav";

export const dynamic = "force-dynamic";

export default async function OwnerLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireSession();
  const scope = await getLocationScope();
  const lang = await getLang();
  const ids = locationIdsForScope(scope);
  const inboxCount = await prisma.customerMessage.count({
    where: {
      locationId: { in: ids },
      status: { in: ["pending_approval", "new"] },
      requiresOwnerApproval: true,
    },
  });

  return (
    <div className="pb-nav min-h-dvh bg-paper">
      <DesktopNav lang={lang} />
      <div className="mx-auto min-h-dvh w-full max-w-lg md:max-w-3xl lg:max-w-5xl">{children}</div>
      <BottomNav inboxCount={inboxCount} lang={lang} />
    </div>
  );
}
