import test from "node:test";
import assert from "node:assert/strict";
import { localizeAlert } from "./alert-i18n";

const yelp = {
  type: "review",
  title: "2-star Yelp review",
  body: "Brad K. mentioned a 20-minute counter wait and salsa heat. No owner reply yet.",
};

test("known alerts come out in the chosen language", () => {
  assert.equal(localizeAlert("es", yelp).title, "Reseña de 2 estrellas en Yelp");
  assert.match(localizeAlert("es", yelp).body, /sin respuesta del dueño/);
  assert.equal(localizeAlert("en", yelp).title, "2-star Yelp review");
});

test("catering and DoorDash alerts are translated", () => {
  assert.equal(
    localizeAlert("es", { type: "message", title: "Allergy + catering need approval", body: "" }).title,
    "Alergia y catering esperan tu aprobación",
  );
  assert.equal(
    localizeAlert("es", { type: "review", title: "1-star DoorDash: never arrived", body: "" }).title,
    "1 estrella en DoorDash: nunca llegó",
  );
});

test("a run-out alert is shown in the chosen language", () => {
  const alert = {
    type: "inventory_runout",
    title: "Tortilla chips runs out in ~4 days",
    body: JSON.stringify({
      es: { title: "Totopos se va a acabar en ~4 días", body: "Cada ~6 días." },
      en: { title: "Tortilla chips runs out in ~4 days", body: "About every 6 days." },
    }),
  };
  assert.equal(localizeAlert("es", alert).title, "Totopos se va a acabar en ~4 días");
  assert.equal(localizeAlert("en", alert).body, "About every 6 days.");
});

test("unknown alerts are shown as stored", () => {
  const custom = { type: "other", title: "Custom", body: "As stored" };
  assert.deepEqual(localizeAlert("es", custom), { title: "Custom", body: "As stored" });
});
