import type { Lang } from "@/lib/i18n";

/**
 * Alerts are stored as English text (title/body) and nothing in the app writes
 * them in production today; the known ones come from the sample seed. Each known
 * alert has a full Spanish and English version here, keyed by type + stored title.
 * Anything unknown is shown exactly as stored.
 */
type Text = { title: string; body: string };
type Entry = { type: string; title: string; es: Text; en: Text };

const KNOWN: Entry[] = [
  {
    type: "fees",
    title: "High DoorDash fee day",
    es: {
      title: "Día de comisiones altas en DoorDash",
      body: "Comisión + cargos de DoorDash son 30% de lo bruto de DoorDash hoy ($337 de $1,124). En local la mezcla sigue sana.",
    },
    en: {
      title: "High DoorDash fee day",
      body: "DoorDash commission + fees are 30% of DoorDash gross today ($337 on $1,124). In-store mix is still healthy.",
    },
  },
  {
    type: "labor",
    title: "Closer overlap tonight",
    es: {
      title: "Cierre con gente de más hoy",
      body: "Nómina de $1,312 sobre $5,842.50 brutos (22.5%), todavía bajo la meta de 25%. Sofía y el expo cierran los dos: manda a uno a casa si bajan los tickets después de las 8.",
    },
    en: {
      title: "Closer overlap tonight",
      body: "Labor is $1,312 on $5,842.50 gross (22.5%), still under the 25% target. Sofia and the expo both close — send one home if tickets slow after 8.",
    },
  },
  {
    type: "review",
    title: "2-star Yelp review",
    es: {
      title: "Reseña de 2 estrellas en Yelp",
      body: "Brad K. mencionó 20 minutos de espera en el mostrador y la salsa muy picante. Todavía sin respuesta del dueño.",
    },
    en: {
      title: "2-star Yelp review",
      body: "Brad K. mentioned a 20-minute counter wait and salsa heat. No owner reply yet.",
    },
  },
  {
    type: "message",
    title: "Allergy + catering need approval",
    es: {
      title: "Alergia y catering esperan tu aprobación",
      body: "Una pregunta por alergia al cacahuate y un pedido de catering para 80 personas están esperando. No se envían borradores hasta que apruebes.",
    },
    en: {
      title: "Allergy + catering need approval",
      body: "A peanut allergy question and an 80-guest catering request are waiting. No drafts are sent until you approve.",
    },
  },
  {
    type: "fees",
    title: "Delivery-heavy mix",
    es: {
      title: "Mucho delivery hoy",
      body: "El delivery del trailer es 68% de lo bruto hoy. El neto después de comisiones queda más bajo que en Glendale: $1,951 netos de $2,419 brutos.",
    },
    en: {
      title: "Delivery-heavy mix",
      body: "Trailer delivery is 68% of gross today. Net after commissions is thinner than Glendale — $1,951 net on $2,419 gross.",
    },
  },
  {
    type: "review",
    title: "1-star DoorDash: never arrived",
    es: {
      title: "1 estrella en DoorDash: nunca llegó",
      body: "El cliente dice que la app lo marcó como entregado. Hay que responder y quizá abrir un caso con soporte de DoorDash (Fase 2).",
    },
    en: {
      title: "1-star DoorDash: never arrived",
      body: "Customer says the app marked it delivered. Needs a reply and possibly a DoorDash support ticket (Phase 2).",
    },
  },
  {
    type: "message",
    title: "Spanish refund + dairy allergy",
    es: {
      title: "Reembolso en español y alergia a lácteos",
      body: "Los tacos de pastor que le faltaron a Héctor y la alergia a lácteos de Chris necesitan aprobación del dueño.",
    },
    en: {
      title: "Spanish refund + dairy allergy",
      body: "Héctor's missing pastor tacos and Chris's dairy allergy both require owner approval.",
    },
  },
  {
    type: "labor",
    title: "Labor over target (Fri)",
    es: {
      title: "Nómina sobre la meta (viernes)",
      body: "Hace cuatro días la nómina llegó a $1,488 sobre $5,630 brutos (26.4%), arriba de la meta de 25%: gente de más al cierre.",
    },
    en: {
      title: "Labor over target (Fri)",
      body: "Four days ago labor hit $1,488 / $5,630 gross (26.4%), over the 25% target — closer overlap.",
    },
  },
];

export function localizeAlert(lang: Lang, alert: { type: string; title: string; body: string }): Text {
  if (alert.type === "inventory_runout") {
    const parsed = parseRunout(alert.body);
    if (parsed) return parsed[lang];
  }
  const entry = KNOWN.find((known) => known.type === alert.type && known.title === alert.title);
  if (!entry) return { title: alert.title, body: alert.body };
  return entry[lang];
}

function parseRunout(body: string): { es: Text; en: Text } | null {
  try {
    const value = JSON.parse(body) as { es?: Text; en?: Text };
    if (value?.es?.title && value?.en?.title && value.es.body != null && value.en.body != null) {
      return { es: value.es, en: value.en };
    }
  } catch {
    return null;
  }
  return null;
}
