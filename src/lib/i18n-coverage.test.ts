import test from "node:test";
import assert from "node:assert/strict";
import { DICTS, type Lang } from "./i18n";
import { localizeStored } from "./stored-copy";

function leaves(value: unknown, path: string, out: Map<string, string>) {
  if (typeof value === "function") {
    out.set(path, "function");
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => leaves(item, `${path}[${index}]`, out));
    return;
  }
  if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      leaves(child, path ? `${path}.${key}` : key, out);
    }
    return;
  }
  out.set(path, typeof value === "string" ? (value.trim() ? "string" : "") : typeof value);
}

test("Spanish and English dictionaries have the same keys and no empty copy", () => {
  const es = new Map<string, string>();
  const en = new Map<string, string>();
  leaves(DICTS.es, "", es);
  leaves(DICTS.en, "", en);
  assert.deepEqual([...es.keys()].sort(), [...en.keys()].sort());
  for (const lang of ["es", "en"] as const) {
    const bag = lang === "es" ? es : en;
    for (const [key, value] of bag) {
      assert.notEqual(value, "", `${lang} ${key} is empty`);
      if (value !== "function") assert.equal(value, "string", `${lang} ${key} is ${value}`);
    }
  }
  assert.ok(es.size > 200);
});

test("login and secondary modules exist in both languages", () => {
  for (const lang of ["es", "en"] as Lang[]) {
    const d = DICTS[lang];
    assert.ok(d.login.welcome);
    assert.ok(d.messages.title);
    assert.ok(d.reviews.title);
    assert.ok(d.delivery.weekly);
    assert.ok(d.expenses.title);
    assert.ok(d.food.title);
    assert.ok(d.inventory.title);
    assert.ok(d.menu.title);
    assert.ok(d.marketing.title);
    assert.equal(d.assistant.suggestions.length, 6);
  }
  assert.notEqual(DICTS.es.login.welcome, DICTS.en.login.welcome);
  assert.notEqual(DICTS.es.messages.title, DICTS.en.messages.title);
  assert.notEqual(DICTS.es.expenses.title, DICTS.en.expenses.title);
});

test("known stored report copy is translated and unknown text is kept", () => {
  const headline = "5 of 5 items keep less than in-store after ~30% commission.";
  assert.match(localizeStored("es", headline), /5 de 5/);
  assert.equal(localizeStored("en", headline), headline);
  assert.equal(localizeStored("es", "Custom note"), "Custom note");
});
