import { bearerMatches } from "@/lib/ingest";
import { syncSquarePayouts } from "@/lib/bank-store";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!bearerMatches(request.headers.get("authorization"), process.env.CRON_SECRET) && !bearerMatches(request.headers.get("authorization"), process.env.INGEST_TOKEN)) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  const owner = await prisma.user.findFirst({ where: { role: "owner" }, select: { id: true } });
  if (!owner) return Response.json({ ok: false, error: "No owner" }, { status: 409 });
  try {
    const result = await syncSquarePayouts(owner.id);
    return Response.json({ ok: result.connected, ...result });
  } catch {
    return Response.json({ ok: false, connected: true, error: "Couldn't sync Square payouts." }, { status: 502 });
  }
}
