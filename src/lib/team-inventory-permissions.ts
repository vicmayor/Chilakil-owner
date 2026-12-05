import { z } from "zod";
import type { LocationScope } from "@/lib/location";
import {
  createTeamInventoryPermissionsClient,
  INVENTORY_PERMISSION_QUERY_LOCATIONS,
  INVENTORY_PERMISSIONS_LIVE_TIMEOUT_MS,
  TeamInventoryPermissionsApiError,
  type InventoryPermissionQueryLocation,
  type TeamInventoryPermissionsClient,
} from "@/lib/team-inventory-permissions-client";

export type { InventoryPermissionQueryLocation, TeamInventoryPermissionsClient };

/** Skip a page-open pull when the last clean read is newer than this. */
export const INVENTORY_PERMISSIONS_FRESH_MS = 60_000;

const permissionLocationSchema = z.enum(INVENTORY_PERMISSION_QUERY_LOCATIONS);

const employeeSchema = z.object({
  id: z.string().trim().min(1).max(120),
  name: z.string().trim().min(1).max(200),
  location: z.string().trim().min(1).max(80),
  role: z.string().trim().max(80),
  canSendInventory: z.boolean(),
  allowedLocations: z.array(permissionLocationSchema).max(8),
  configured: z.boolean(),
});

const responseSchema = z.object({
  employees: z.array(employeeSchema).max(500),
});

export type InventoryPermissionEmployee = {
  id: string;
  name: string;
  location: string;
  role: string;
  canSendInventory: boolean;
  allowedLocations: InventoryPermissionQueryLocation[];
  /** False means the employee still uses Team's default rule. */
  configured: boolean;
};

export type InventoryPermissionsSnapshot = {
  employees: InventoryPermissionEmployee[];
  fetchedAt: string;
};

export type InventoryPermissionsResult = {
  status: "ready" | "unavailable";
  employees: InventoryPermissionEmployee[];
  stale: boolean;
  fetchedAt: string | null;
};

export type InventoryPermissionCache = {
  read(): InventoryPermissionsSnapshot | null;
  write(snapshot: InventoryPermissionsSnapshot): void;
};

const SHARED_CACHE_KEY = "__chilakilInventoryPermissions";

type GlobalWithCache = typeof globalThis & {
  [SHARED_CACHE_KEY]?: InventoryPermissionCache;
};

export function memoryInventoryPermissionCache(
  initial: InventoryPermissionsSnapshot | null = null,
): InventoryPermissionCache {
  let snapshot = initial;
  return {
    read() {
      return snapshot;
    },
    write(next) {
      snapshot = next;
    },
  };
}

/** Last good payload for this server process. A failed pull does not erase it. */
export function sharedInventoryPermissionCache(): InventoryPermissionCache {
  const g = globalThis as GlobalWithCache;
  if (!g[SHARED_CACHE_KEY]) g[SHARED_CACHE_KEY] = memoryInventoryPermissionCache();
  return g[SHARED_CACHE_KEY];
}

export function parseInventoryPermissions(
  payload: unknown,
): { ok: true; employees: InventoryPermissionEmployee[] } | { ok: false; error: string } {
  const parsed = responseSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: formatZod(parsed.error) };
  const employees = parsed.data.employees.map((row) => ({
    id: row.id,
    name: row.name,
    location: row.location,
    role: row.role,
    canSendInventory: row.canSendInventory,
    allowedLocations: orderedLocations(row.allowedLocations),
    configured: row.configured,
  }));
  return { ok: true, employees: mergeInventoryPermissionEmployees(employees) };
}

/**
 * One row per employee id. Allowed locations are a set, never a count added across stores.
 * `configured` stays false only when every copy says the default rule is still in use.
 */
export function mergeInventoryPermissionEmployees(
  ...groups: InventoryPermissionEmployee[][]
): InventoryPermissionEmployee[] {
  const byId = new Map<string, InventoryPermissionEmployee>();
  for (const group of groups) {
    for (const employee of group) {
      const prev = byId.get(employee.id);
      if (!prev) {
        byId.set(employee.id, {
          ...employee,
          allowedLocations: orderedLocations(employee.allowedLocations),
        });
        continue;
      }
      byId.set(employee.id, {
        id: prev.id,
        name: prev.name || employee.name,
        location: prev.location || employee.location,
        role: prev.role || employee.role,
        canSendInventory: prev.canSendInventory || employee.canSendInventory,
        configured: prev.configured || employee.configured,
        allowedLocations: orderedLocations([...prev.allowedLocations, ...employee.allowedLocations]),
      });
    }
  }
  return [...byId.values()];
}

/**
 * Glendale and Avondale show people allowed at that store.
 * Todos shows each person once, with their locations. It does not add the two lists together.
 */
export function filterInventoryPermissions(
  employees: InventoryPermissionEmployee[],
  scope: LocationScope,
): InventoryPermissionEmployee[] {
  const visible =
    scope === "all"
      ? employees
      : employees.filter((employee) => employee.allowedLocations.includes(scopeLabel(scope)));
  return [...visible].sort((a, b) => a.name.localeCompare(b.name, "es") || a.id.localeCompare(b.id));
}

export function permissionsAreFresh(fetchedAt: string, now: Date, minIntervalMs: number): boolean {
  const then = new Date(fetchedAt).getTime();
  if (Number.isNaN(then)) return false;
  return now.getTime() - then < minIntervalMs;
}

/**
 * Read both stores and keep the last good list.
 * 404 (Team not upgraded yet) and any other failure leave that list in place.
 * With no list yet, the result is unavailable and the page can still render.
 */
export async function loadInventoryPermissions(options?: {
  client?: TeamInventoryPermissionsClient | null;
  cache?: InventoryPermissionCache;
  now?: Date;
  minIntervalMs?: number;
}): Promise<InventoryPermissionsResult> {
  const cache = options?.cache ?? sharedInventoryPermissionCache();
  const now = options?.now ?? new Date();
  const client =
    options && "client" in options
      ? options.client
      : createTeamInventoryPermissionsClient(process.env, fetch, INVENTORY_PERMISSIONS_LIVE_TIMEOUT_MS);

  const cached = cache.read();
  if (
    cached &&
    options?.minIntervalMs != null &&
    permissionsAreFresh(cached.fetchedAt, now, options.minIntervalMs)
  ) {
    return ready(cached, false);
  }

  if (!client) return cached ? ready(cached, true) : unavailable();

  try {
    const [glendale, avondale] = await Promise.all([
      client.fetchPermissions("Glendale"),
      client.fetchPermissions("Avondale"),
    ]);
    const left = parseInventoryPermissions(glendale);
    const right = parseInventoryPermissions(avondale);
    if (!left.ok) throw new Error(left.error);
    if (!right.ok) throw new Error(right.error);
    const snapshot: InventoryPermissionsSnapshot = {
      employees: mergeInventoryPermissionEmployees(left.employees, right.employees),
      fetchedAt: now.toISOString(),
    };
    cache.write(snapshot);
    return ready(snapshot, false);
  } catch (error) {
    if (!(error instanceof TeamInventoryPermissionsApiError) || error.status !== 404) {
      const detail =
        error instanceof TeamInventoryPermissionsApiError
          ? error.status
          : error instanceof Error
            ? error.name
            : "unknown";
      console.error("Inventory permissions pull failed", detail);
    }
    return cached ? ready(cached, true) : unavailable();
  }
}

function ready(snapshot: InventoryPermissionsSnapshot, stale: boolean): InventoryPermissionsResult {
  return {
    status: "ready",
    employees: snapshot.employees,
    stale,
    fetchedAt: snapshot.fetchedAt,
  };
}

function unavailable(): InventoryPermissionsResult {
  return { status: "unavailable", employees: [], stale: false, fetchedAt: null };
}

function scopeLabel(scope: Exclude<LocationScope, "all">): InventoryPermissionQueryLocation {
  return scope === "glendale" ? "Glendale" : "Avondale";
}

function orderedLocations(
  values: readonly InventoryPermissionQueryLocation[],
): InventoryPermissionQueryLocation[] {
  const present = new Set(values);
  return INVENTORY_PERMISSION_QUERY_LOCATIONS.filter((location) => present.has(location));
}

function formatZod(error: z.ZodError): string {
  return error.issues.map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`).join("; ");
}
