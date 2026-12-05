import { MoreScreen } from "@/components/more-screen";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getLang } from "@/lib/lang";
import { locationIdsForScope } from "@/lib/location";
import { getLocationScope } from "@/lib/scope";

export const metadata = { title: "Más" };

export default async function MorePage() {
  const session = await requireSession();
  const scope = await getLocationScope();
  const lang = await getLang();
  const [passkeys, inboxCount] = await Promise.all([
    prisma.passkey.count({ where: { userId: session.id } }),
    prisma.customerMessage.count({
      where: {
        locationId: { in: locationIdsForScope(scope) },
        status: { in: ["pending_approval", "new"] },
        requiresOwnerApproval: true,
      },
    }),
  ]);
  return (
    <MoreScreen name={session.name} scope={scope} faceIdEnabled={passkeys > 0} lang={lang} inboxCount={inboxCount} />
  );
}
