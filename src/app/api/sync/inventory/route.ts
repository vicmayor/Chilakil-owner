import { bearerMatches } from "@/lib/ingest";
import { syncSquareOrderLines } from "@/lib/square-orders";
import { syncTeamInventory } from "@/lib/team-inventory-sync";

// External schedulers should POST here about every 15 minutes during the day.
// This route always calls Team. The inventory page applies the 60-second skip.

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}

async function handle(request: Request) {
  if (!isSyncAuthorized(request)) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await syncTeamInventory();
    const square = await syncSquareQuietly();
    return Response.json({ ...result, square });
  } catch (error) {
    console.error("Inventory sync failed", error instanceof Error ? error.message : "unknown");
    return Response.json(
      { ok: false, connected: true, counts: [], error: "Couldn't sync inventory." },
      { status: 502 },
    );
  }
}

async function syncSquareQuietly() {
  try {
    return await syncSquareOrderLines();
  } catch (error) {
    console.error("Square order sync failed", error instanceof Error ? error.message : "unknown");
    return { ok: false, connected: true, counts: [], error: "Couldn't sync Square orders." };
  }
}

function isSyncAuthorized(request: Request): boolean {
  const header = request.headers.get("authorization");
  return bearerMatches(header, process.env.CRON_SECRET) || bearerMatches(header, process.env.INGEST_TOKEN);
}
