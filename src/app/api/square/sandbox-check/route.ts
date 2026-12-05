import { getSession } from "@/lib/auth";

const squareLocationsUrl = "https://connect.squareupsandbox.com/v2/locations";
const headers = { "Cache-Control": "private, no-store" };

export async function GET() {
  if (process.env.VERCEL_ENV !== "preview") {
    return new Response(null, { status: 404, headers });
  }

  const session = await getSession();
  if (session?.role !== "owner") {
    return Response.json({ error: "Owner sign-in required." }, { status: 401, headers });
  }

  const token = process.env.SQUARE_SANDBOX_ACCESS_TOKEN?.trim();
  if (!token) {
    return Response.json(
      { error: "Square Sandbox access token is not configured." },
      { status: 503, headers },
    );
  }

  try {
    const squareResponse = await fetch(squareLocationsUrl, {
      headers: { Authorization: `Bearer ${token}`, "Square-Version": "2026-11-18" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (!squareResponse.ok) {
      return Response.json(
        { error: "Square Sandbox rejected the locations request.", squareStatus: squareResponse.status },
        { status: 502, headers },
      );
    }

    const data = await squareResponse.json();
    if (!Array.isArray(data.locations)) {
      return Response.json(
        { error: "Unexpected response from Square Sandbox." },
        { status: 502, headers },
      );
    }
    return Response.json(
      { ok: true, environment: "sandbox", locationCount: data.locations.length },
      { headers },
    );
  } catch {
    return Response.json(
      { error: "Could not read locations from Square Sandbox." },
      { status: 502, headers },
    );
  }
}
