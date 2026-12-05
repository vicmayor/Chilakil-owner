import { readTeamApiKey, readTeamBaseUrl } from "@/lib/team-hours-client";

/** Query values for GET /api/v1/inventory-permissions. Team uses these labels. */
export const INVENTORY_PERMISSION_QUERY_LOCATIONS = ["Glendale", "Avondale"] as const;

export type InventoryPermissionQueryLocation = (typeof INVENTORY_PERMISSION_QUERY_LOCATIONS)[number];

export type TeamInventoryPermissionsClient = {
  fetchPermissions(location: InventoryPermissionQueryLocation): Promise<unknown>;
};

type TeamPermissionsEnv = {
  CHILAKIL_TEAM_API_URL?: string;
  CHILAKIL_TEAM_API_KEY?: string;
  CHILAKIL_TEAM_API_TOKEN?: string;
  [key: string]: string | undefined;
};

/** Page-open pulls use a short timeout so a hung Team response does not hold the screen. */
export const INVENTORY_PERMISSIONS_LIVE_TIMEOUT_MS = 8_000;

export class TeamInventoryPermissionsApiError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Team inventory permissions API returned ${status}`);
    this.name = "TeamInventoryPermissionsApiError";
    this.status = status;
  }
}

/**
 * Read-only client for GET {base}/api/v1/inventory-permissions.
 * Same base URL and Bearer key as hours and inventory. The key is never placed in the URL.
 * Owner does not write permissions through this call.
 */
export function createTeamInventoryPermissionsClient(
  env: TeamPermissionsEnv = process.env,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 20_000,
): TeamInventoryPermissionsClient | null {
  const baseUrl = readTeamBaseUrl(env);
  const token = readTeamApiKey(env);
  if (!baseUrl || !token) return null;

  return {
    async fetchPermissions(location) {
      const url = new URL(`${baseUrl}/api/v1/inventory-permissions`);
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
      if (!response.ok) throw new TeamInventoryPermissionsApiError(response.status);
      return response.json() as Promise<unknown>;
    },
  };
}
