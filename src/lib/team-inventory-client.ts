import { readTeamApiKey, readTeamBaseUrl, type TeamHoursLocationQuery } from "@/lib/team-hours-client";

export type TeamInventoryLocationQuery = TeamHoursLocationQuery;

export type TeamInventoryClient = {
  fetchInventory(location: TeamInventoryLocationQuery): Promise<unknown>;
  /** Optional until Team ships GET /api/v1/inventory-events. A 404 falls back to sync snapshots. */
  fetchEvents?(location: TeamInventoryLocationQuery, sinceMs: number): Promise<unknown>;
};

type TeamInventoryEnv = {
  CHILAKIL_TEAM_API_URL?: string;
  CHILAKIL_TEAM_API_KEY?: string;
  CHILAKIL_TEAM_API_TOKEN?: string;
  [key: string]: string | undefined;
};

/** Page-open pulls use a short timeout so a hung Team response does not hold the screen. */
export const INVENTORY_LIVE_TIMEOUT_MS = 8_000;

/** Skip a page-open pull when the last clean sync is newer than this. */
export const INVENTORY_SYNC_FRESH_MS = 60_000;

export class TeamInventoryApiError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Team inventory API returned ${status}`);
    this.name = "TeamInventoryApiError";
    this.status = status;
  }
}

/** Same key and base URL as the hours client. Inventory also needs inventory:read. */
export function teamInventoryConfigured(env: TeamInventoryEnv = process.env): boolean {
  return createTeamInventoryClient(env) != null;
}

/**
 * Read-only client for GET {base}/api/v1/inventory.
 * The key is sent only as Authorization: Bearer. It is never placed in the URL.
 */
export function createTeamInventoryClient(
  env: TeamInventoryEnv = process.env,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 20_000,
): TeamInventoryClient | null {
  const baseUrl = readTeamBaseUrl(env);
  const token = readTeamApiKey(env);
  if (!baseUrl || !token) return null;

  return {
    async fetchInventory(location) {
      const url = new URL(`${baseUrl}/api/v1/inventory`);
      url.searchParams.set("location", location);
      const response = await fetchImpl(url, {
        method: "GET",
        headers: {
          accept: "application/json",
          authorization: `Bearer ${token}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) throw new TeamInventoryApiError(response.status);
      return response.json() as Promise<unknown>;
    },
    async fetchEvents(location, sinceMs) {
      const url = new URL(`${baseUrl}/api/v1/inventory-events`);
      url.searchParams.set("location", location);
      url.searchParams.set("since", String(Math.max(0, Math.trunc(sinceMs))));
      const response = await fetchImpl(url, {
        method: "GET",
        headers: {
          accept: "application/json",
          authorization: `Bearer ${token}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) throw new TeamInventoryApiError(response.status);
      return response.json() as Promise<unknown>;
    },
  };
}
