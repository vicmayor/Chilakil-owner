import test from "node:test";
import assert from "node:assert/strict";
import {
  createTeamInventoryPermissionsClient,
  TeamInventoryPermissionsApiError,
} from "./team-inventory-permissions-client";
import {
  filterInventoryPermissions,
  loadInventoryPermissions,
  memoryInventoryPermissionCache,
  mergeInventoryPermissionEmployees,
  parseInventoryPermissions,
  type InventoryPermissionEmployee,
  type TeamInventoryPermissionsClient,
} from "./team-inventory-permissions";

const ana: InventoryPermissionEmployee = {
  id: "ana",
  name: "Ana Ruiz",
  location: "Glendale",
  role: "Gerente",
  canSendInventory: true,
  allowedLocations: ["Glendale", "Avondale"],
  configured: true,
};

const luis: InventoryPermissionEmployee = {
  id: "luis",
  name: "Luis Peña",
  location: "Glendale",
  role: "Cocina",
  canSendInventory: true,
  allowedLocations: ["Glendale"],
  configured: false,
};

const marisol: InventoryPermissionEmployee = {
  id: "marisol",
  name: "Marisol Vega",
  location: "Avondale",
  role: "Ventana",
  canSendInventory: false,
  allowedLocations: ["Avondale"],
  configured: true,
};

function payload(employees: InventoryPermissionEmployee[]) {
  return { employees };
}

function clientFor(
  handler: (location: "Glendale" | "Avondale") => Promise<unknown> | unknown,
): TeamInventoryPermissionsClient {
  return {
    async fetchPermissions(location) {
      return handler(location);
    },
  };
}

test("parsing keeps the send flag, locations, and the default-rule marker", () => {
  const parsed = parseInventoryPermissions(
    payload([
      { ...luis, allowedLocations: ["Glendale", "Glendale"] },
      ana,
      marisol,
    ]),
  );
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const byId = new Map(parsed.employees.map((employee) => [employee.id, employee]));
  assert.equal(byId.get("luis")?.canSendInventory, true);
  assert.equal(byId.get("luis")?.configured, false);
  assert.deepEqual(byId.get("luis")?.allowedLocations, ["Glendale"]);
  assert.equal(byId.get("ana")?.configured, true);
  assert.deepEqual(byId.get("ana")?.allowedLocations, ["Glendale", "Avondale"]);
  assert.equal(byId.get("marisol")?.canSendInventory, false);
  assert.equal(parsed.employees.filter((employee) => employee.id === "luis").length, 1);
});

test("a bad location or a non-boolean flag is rejected", () => {
  const phoenix = parseInventoryPermissions(
    payload([{ ...ana, allowedLocations: ["Phoenix"] as unknown as InventoryPermissionEmployee["allowedLocations"] }]),
  );
  assert.equal(phoenix.ok, false);
  const flag = parseInventoryPermissions(
    payload([{ ...ana, canSendInventory: "true" as unknown as boolean }]),
  );
  assert.equal(flag.ok, false);
  assert.equal(parseInventoryPermissions({}).ok, false);
  assert.equal(parseInventoryPermissions(null).ok, false);
});

test("merging two location responses keeps one row and does not add people", () => {
  const merged = mergeInventoryPermissionEmployees(
    [
      { ...ana, allowedLocations: ["Glendale"] },
      luis,
    ],
    [
      { ...ana, allowedLocations: ["Avondale"], configured: false },
      marisol,
    ],
  );
  assert.equal(merged.length, 3);
  const anaRow = merged.find((employee) => employee.id === "ana");
  assert.deepEqual(anaRow?.allowedLocations, ["Glendale", "Avondale"]);
  assert.equal(anaRow?.canSendInventory, true);
  assert.equal(anaRow?.configured, true);
  assert.equal(merged.filter((employee) => employee.id === "ana").length, 1);
});

test("Glendale, Avondale, and Todos filter by allowed location and never sum the lists", () => {
  const employees = [ana, luis, marisol];
  const glendale = filterInventoryPermissions(employees, "glendale");
  const avondale = filterInventoryPermissions(employees, "avondale");
  const all = filterInventoryPermissions(employees, "all");
  assert.deepEqual(
    glendale.map((employee) => employee.id),
    ["ana", "luis"],
  );
  assert.deepEqual(
    avondale.map((employee) => employee.id),
    ["ana", "marisol"],
  );
  assert.equal(all.length, 3);
  assert.notEqual(all.length, glendale.length + avondale.length);
  assert.equal(all.filter((employee) => employee.id === "ana").length, 1);
  assert.deepEqual(all.map((employee) => employee.id), ["ana", "luis", "marisol"]);
});

test("the first 404 is an empty state and a later 404 keeps the last good list", async () => {
  const cache = memoryInventoryPermissionCache();
  let mode: "ok" | "missing" = "missing";
  const client = clientFor((location) => {
    if (mode === "missing") throw new TeamInventoryPermissionsApiError(404);
    if (location === "Glendale") return payload([ana, luis]);
    return payload([{ ...ana, allowedLocations: ["Avondale"] }, marisol]);
  });

  const first = await loadInventoryPermissions({ client, cache, now: new Date("2026-10-08T17:00:00Z") });
  assert.equal(first.status, "unavailable");
  assert.deepEqual(first.employees, []);
  assert.equal(first.stale, false);
  assert.equal(cache.read(), null);

  mode = "ok";
  const savedAt = new Date("2026-10-08T17:05:00Z");
  const saved = await loadInventoryPermissions({ client, cache, now: savedAt });
  assert.equal(saved.status, "ready");
  assert.equal(saved.stale, false);
  assert.equal(saved.employees.length, 3);
  assert.equal(cache.read()?.fetchedAt, savedAt.toISOString());

  mode = "missing";
  const again = await loadInventoryPermissions({
    client,
    cache,
    now: new Date("2026-10-08T18:00:00Z"),
  });
  assert.equal(again.status, "ready");
  assert.equal(again.stale, true);
  assert.equal(again.employees.length, 3);
  assert.equal(again.fetchedAt, savedAt.toISOString());
  assert.equal(cache.read()?.employees.length, 3);
  assert.equal(cache.read()?.fetchedAt, savedAt.toISOString());
});

test("a network failure or a bad payload does not replace the last good list", async () => {
  const cache = memoryInventoryPermissionCache();
  let fail: "no" | "network" | "shape" = "no";
  const client = clientFor((location) => {
    if (fail === "network") throw new TypeError("fetch failed");
    if (fail === "shape") return { employees: [{ id: "x" }] };
    return location === "Glendale" ? payload([luis]) : payload([marisol]);
  });
  const now = new Date("2026-10-08T17:10:00Z");
  const saved = await loadInventoryPermissions({ client, cache, now });
  assert.equal(saved.employees.length, 2);

  fail = "network";
  const down = await loadInventoryPermissions({ client, cache, now: new Date("2026-10-08T18:10:00Z") });
  assert.equal(down.stale, true);
  assert.deepEqual(
    down.employees.map((employee) => employee.id),
    ["luis", "marisol"],
  );

  fail = "shape";
  const bad = await loadInventoryPermissions({ client, cache, now: new Date("2026-10-08T18:20:00Z") });
  assert.equal(bad.stale, true);
  assert.equal(bad.fetchedAt, now.toISOString());
  assert.equal(cache.read()?.employees.length, 2);
});

test("a fresh list skips the network and a missing key does not throw", async () => {
  const cache = memoryInventoryPermissionCache();
  let calls = 0;
  const client = clientFor((location) => {
    calls += 1;
    return location === "Glendale" ? payload([ana]) : payload([marisol]);
  });
  const firstNow = new Date("2026-10-08T17:00:00Z");
  await loadInventoryPermissions({ client, cache, now: firstNow, minIntervalMs: 60_000 });
  assert.equal(calls, 2);
  const second = await loadInventoryPermissions({
    client,
    cache,
    now: new Date("2026-10-08T17:00:30Z"),
    minIntervalMs: 60_000,
  });
  assert.equal(calls, 2);
  assert.equal(second.stale, false);
  assert.equal(second.employees.length, 2);

  const offline = await loadInventoryPermissions({
    client: null,
    cache: memoryInventoryPermissionCache(),
  });
  assert.equal(offline.status, "unavailable");
});

test("the permissions client reuses the bearer key and does not put it in the URL", async () => {
  assert.equal(createTeamInventoryPermissionsClient({}), null);

  let seenUrl = "";
  let seenAuthorization = "";
  const client = createTeamInventoryPermissionsClient(
    {
      CHILAKIL_TEAM_API_URL: "https://team.example.com/",
      CHILAKIL_TEAM_API_KEY: "live-key",
      CHILAKIL_TEAM_API_TOKEN: "legacy-token",
    },
    async (url, init) => {
      seenUrl = String(url);
      seenAuthorization = new Headers(init?.headers).get("authorization") ?? "";
      return new Response("missing", { status: 404 });
    },
  );
  assert.ok(client);
  await assert.rejects(
    () => client.fetchPermissions("Avondale"),
    (error: unknown) => {
      assert.ok(error instanceof TeamInventoryPermissionsApiError);
      assert.equal(error.status, 404);
      assert.equal(error.message.includes("live-key"), false);
      assert.equal(error.message.includes("missing"), false);
      return true;
    },
  );
  assert.equal(seenUrl, "https://team.example.com/api/v1/inventory-permissions?location=Avondale");
  assert.equal(seenAuthorization, "Bearer live-key");
  assert.equal(seenUrl.includes("live-key"), false);
  assert.equal(seenUrl.includes("legacy-token"), false);
});
