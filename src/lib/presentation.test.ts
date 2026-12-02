import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { presentationSales } from "./presentation-data";
import { proxy } from "../proxy";
import { signSession, SESSION_COOKIE } from "./session-token";

test("presentation contains only synthetic sample records and independent location totals", () => {
  const view = presentationSales("2026-12-02");
  assert.equal(view.history.length, 14);
  assert.ok(view.history.every(row => row.days.every(day => day?.sample && day.source === "sample")));
  assert.notEqual(view.featured[0]?.netSales, view.featured[1]?.netSales);
});

test("presentation keeps live pages and API calls out, including reloads", async () => {
  const before = process.env.AUTH_SECRET;
  process.env.AUTH_SECRET = "local-presentation-test-key-not-a-production-secret";
  try {
    const token = await signSession({ id: "test-owner", email: "owner@example.test", name: "Demo", role: "owner" });
    const headers = { cookie: `${SESSION_COOKIE}=${token}; chilakil-presentation=1` };
    for (const path of ["/employees", "/dashboard", "/more", "/sales", "/inventory"]) {
      const response = await proxy(new NextRequest(`https://example.test${path}`, { headers }));
      assert.equal(response.headers.get("location"), "https://example.test/concepto-2");
    }
    for (const method of ["GET", "POST"]) {
      const response = await proxy(new NextRequest("https://example.test/api/assistant", { headers, method }));
      assert.equal(response.status, 403);
    }
    const blockedWrite = await proxy(new NextRequest("https://example.test/employees", { headers, method: "POST" }));
    assert.equal(blockedWrite.status, 403);
    const demo = await proxy(new NextRequest("https://example.test/concepto-2", { headers }));
    assert.equal(demo.headers.get("x-middleware-next"), "1");
    const live = await proxy(new NextRequest("https://example.test/dashboard", { headers: { cookie: `${SESSION_COOKIE}=${token}` } }));
    assert.equal(live.headers.get("x-middleware-next"), "1");
  } finally {
    if (before === undefined) delete process.env.AUTH_SECRET; else process.env.AUTH_SECRET = before;
  }
});
