import { bearerMatches } from "@/lib/ingest";
import { syncSquareOrderLines } from "@/lib/square-orders";

// Read-only Square order lines. Same scheduler auth as inventory. Needs ORDERS_READ.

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
    const result = await syncSquareOrderLines();
    return Response.json(result);
  } catch (error) {
    console.error("Square order sync failed", error instanceof Error ? error.message : "unknown");
    return Response.json({ ok: false, connected: true, counts: [], error: "Couldn't sync Square orders." }, { status: 502 });
  }
}

function isSyncAuthorized(request: Request): boolean {
  const header = request.headers.get("authorization");
  return bearerMatches(header, process.env.CRON_SECRET) || bearerMatches(header, process.env.INGEST_TOKEN);
}
