import type { LocationScope } from "@/lib/location";
import { EXTRA } from "@/lib/i18n-extra";

/** Spanish first. English is a full translation, not a fallback. */
export const LANGS = ["es", "en"] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_COOKIE = "chilakil_lang";
export const DEFAULT_LANG: Lang = "es";

export function parseLang(value: string | undefined | null): Lang {
  return value === "en" ? "en" : DEFAULT_LANG;
}

/** Intl locale for dates. Money stays en-US ($4,510) in both languages. */
export function intlLocale(lang: Lang): string {
  return lang === "en" ? "en-US" : "es-MX";
}

const es = {
  nav: {
    sections: "Secciones",
    home: "Inicio",
    sales: "Ventas",
    team: "Equipo",
    more: "Más",
  },
  scope: {
    label: "Local",
    glendale: "Glendale",
    avondale: "Avondale",
    all: "Todos",
    combined: "Combinado",
    combinedNote: "Glendale + Avondale combinados. Cada local se ve por separado abajo.",
    singleNote: "Solo este local. El otro no entra en estas cifras.",
  },
  common: {
    sample: "Datos de ejemplo",
    noData: "Sin datos",
    orders: "pedidos",
    order: "pedido",
    syncedAt: (stamp: string) => `Actualizado ${stamp}`,
    notConnected: "No conectado",
    loading: "Cargando",
    vsLastWeekday: (weekday: string) => `vs. ${weekday} pasado`,
    vsPrevWeek: "vs. semana anterior",
    viewSales: "Ver ventas",
    viewTeam: "Ver equipo",
  },
  home: {
    title: "Inicio",
    greeting: (part: "morning" | "afternoon" | "evening", name: string) =>
      `${part === "morning" ? "Buenos días" : part === "afternoon" ? "Buenas tardes" : "Buenas noches"}, ${name}`,
    notifications: (n: number) => (n === 0 ? "Avisos" : `Avisos, ${n} nuevos`),
    netSalesOf: (day: string) => `Ventas netas de ${day}`,
    today: "hoy",
    yesterday: "ayer",
    last7: "Últimos 7 días",
    chartLabel: "Ventas netas de los últimos 7 días",
    avgTicket: "Ticket promedio",
    netPerOrder: "neto por pedido",
    orders: "Pedidos",
    customers: (total: number, fresh: number) => `${total} clientes · ${fresh} nuevos`,
    customersUnknown: "clientes sin dato",
    onShiftNow: (n: number) => (n === 1 ? "1 en turno ahora" : `${n} en turno ahora`),
    nobodyOnShift: "Nadie en turno ahora",
    laborTitle: (day: string) => `Ventas vs. nómina · ${day}`,
    net: "Ventas netas",
    payroll: "Nómina",
    laborPct: "Mano de obra",
    overTarget: "Pasa la meta",
    withinTarget: "Dentro de la meta",
    laborFormula: "Costo de mano de obra del día",
    target: (p: string) => `Meta ${p}`,
    noLabor: "Sin nómina registrada para este día.",
    byChannel: "Por canal",
    toReview: "Para revisar",
    nothingToReview: "Nada pendiente. Todo en orden.",
    noSales: "Todavía no hay ventas importadas para este local.",
    lowStock: (item: string) => `${item} bajo el mínimo`,
    missingClockOut: (name: string) => `${name} no marcó salida`,
  },
  channels: {
    in_store: "En local",
    doordash: "DoorDash",
    ubereats: "Uber Eats",
    grubhub: "Grubhub",
  },
  sales: {
    title: "Ventas",
    period: "Periodo",
    week: "Semana",
    day: "Día",
    weekRange: (range: string) => `Semana ${range}`,
    weekChart: "Ventas netas por día de la semana",
    best: (day: string) => `El mejor día fue ${day}`,
    orders: "Pedidos",
    avgTicket: "Ticket prom.",
    bestDay: "Mejor día",
    customers: "Clientes",
    identified: (n: string) => `${n} identificados`,
    newC: "nuevos",
    returning: "recurrentes",
    noCustomerData: "Square no mandó conteo de clientes para este periodo.",
    byDay: "Por día",
    perTicket: (t: string) => `${t} por ticket`,
    dayDetail: "Detalle del día",
    gross: "Ventas brutas",
    discounts: "Descuentos",
    refunds: "Reembolsos",
    tips: "Propinas",
    tax: "Impuesto",
    tipsTaxNote: "Propinas e impuesto de ventas no cuentan como ingreso.",
    noSales: "Todavía no hay ventas importadas.",
    noSalesBody: "Cuando Square mande el día aparece aquí. Glendale y Avondale siempre separados.",
    noDay: "Sin reporte este día.",
    byLocation: "Por local",
    netSales: "Ventas netas",
    previous: "Periodo anterior",
    next: "Periodo siguiente",
  },
  team: {
    title: "Equipo",
    onShiftNow: "En turno ahora",
    workedToday: (h: string) => `${h} trabajadas hoy`,
    since: (t: string) => `desde las ${t}`,
    nobody: "Nadie ha marcado entrada.",
    weekHours: "Horas esta semana",
    payEstimate: "Pago estimado",
    missingOut: (name: string) => `${name} no marcó salida`,
    missingOutNote: (when: string) => `Falta salida · ${when} · pide corrección en Chilakil Team`,
    hoursByPerson: "Horas por persona",
    line40: "La línea marca 40 h",
    overtime: (name: string, h: string) => `${name}: ${h} extra`,
    nobodyOver: "Nadie pasa de 40 h",
    noHours: "Todavía no hay horas sincronizadas.",
    noHoursBody: "Sincroniza para traer el periodo de domingo a sábado. Glendale y Avondale quedan separados.",
    notConnected: "Chilakil Team no está conectado.",
    notConnectedBody: "Falta la clave de Team en Vercel. Las horas son solo lectura.",
    payNote: "El pago estimado no incluye horas extra, propinas ni impuestos.",
    periodDetail: "Detalle del periodo",
    pending: "Pendiente",
    approved: "Aprobado",
    sync: "Sincronizar",
    syncing: "Sincronizando…",
    readOnly: "Solo lectura: las correcciones se hacen en Chilakil Team.",
    hours: "Horas",
    basePay: "Pago base",
    laborPct: "% mano de obra",
    noSquare: "Sin ventas de Square para estas fechas",
    squareHint: (gross: string, days: string) => `${gross} brutas · ${days}`,
    daysAll: (n: number) => `${n} días`,
    daysSome: (have: number, of: number) => `${have} de ${of} días con datos`,
    baseNote: "El pago base no incluye horas extra, propinas ni impuestos.",
    cashVsEstimate: (paid: string, estimate: string) => `Pagado ${paid} · estimado ${estimate}`,
    cashLaborNote: "El % de mano de obra usa el efectivo registrado, en lugar de horas × tarifa, cuando esa persona tiene un pago en esa semana.",
    approvalBoth: "Esta aprobación cubre los dos locales.",
    rateLine: (h: string, rate: string) => `${h} h · tarifa actual ${rate}/h`,
    ratesApplied: (rates: string) => `Tarifas aplicadas ${rates}`,
    openShifts: (n: number) => (n === 1 ? "Turno abierto · no cuenta" : `${n} turnos abiertos · no cuentan`),
    punches: "Marcajes",
    openShift: "Turno abierto",
    notCounted: "no cuenta",
    clockInAt: (t: string) => `entrada ${t}`,
    breakAt: (t: string) => `Descanso ${t}`,
    hoursByDay: "Horas por día",
    noHoursDay: "sin horas",
    unpaidBreak: (m: number) => `${m} min de descanso sin pago, ya descontados.`,
    breaksNotRecorded: "No se registraron las horas del descanso.",
    synced: "Sincronizado",
    syncFailed: "No se pudieron sincronizar las horas.",
    payPeriod: "Periodo de pago",
    sunSat: "Domingo a sábado · cada local por separado.",
  },
  more: {
    title: "Más",
    owner: "Dueño",
    salesDelivery: "Ventas y delivery",
    kitchen: "Cocina y costos",
    customers: "Clientes y marketing",
    team: "Equipo",
    books: "Contabilidad",
    connected: "Apps conectadas",
    connectedYes: "Conectada",
    connectedNo: "Aún no",
    language: "Idioma",
    refresh: "Actualizar app",
    refreshing: "Actualizando…",
    signOut: "Cerrar sesión",
    scopeAll: "Restaurante Glendale · trailer Avondale",
    bothLocations: "Glendale y Avondale",
    modules: {
      "/dashboard": "Inicio",
      "/sales": "Ventas",
      "/doordash": "DoorDash",
      "/ubereats": "Uber Eats",
      "/grubhub": "Grubhub",
      "/expenses": "Gastos",
      "/food-cost": "Food cost",
      "/inventory": "Inventario",
      "/menu": "Menú y recetas",
      "/messages": "Mensajes",
      "/reviews": "Reseñas",
      "/marketing": "Marketing",
      "/employees": "Equipo y horas",
      "/assistant": "Asistente",
      "/accounting": "Contabilidad",
    } as Record<string, string>,
  },
  faceId: {
    enable: "Activar Face ID",
    body: "Entra con tu cara la próxima vez. Tu contraseña queda de respaldo.",
    waiting: "Esperando Face ID…",
    on: "Face ID activado",
    onBody: "La próxima vez puedes entrar con Face ID. La contraseña sigue funcionando.",
    unsupported: "Este navegador no puede usar Face ID.",
    notStarted: "No se pudo iniciar Face ID.",
    notSaved: "No se pudo guardar Face ID.",
    cancelled: "Se canceló Face ID.",
    already: "Este iPhone ya tiene Face ID para Chilakil.",
    failed: "No se pudo activar Face ID.",
  },
  stock: {
    title: (place: string) => `Inventario · ${place}`,
    note: (out: number, low: number) => `Se terminó ${out} · queda poco ${low}`,
  },
  weekdaysShort: ["D", "L", "M", "M", "J", "V", "S"],
  ...EXTRA.es,
};

export type Dict = typeof es;

const en: Dict = {
  nav: {
    sections: "Sections",
    home: "Home",
    sales: "Sales",
    team: "Team",
    more: "More",
  },
  scope: {
    label: "Location",
    glendale: "Glendale",
    avondale: "Avondale",
    all: "All",
    combined: "Combined",
    combinedNote: "Glendale + Avondale combined. Each location is shown on its own below.",
    singleNote: "This location only. The other store is not in these numbers.",
  },
  common: {
    sample: "Sample data",
    noData: "No data",
    orders: "orders",
    order: "order",
    syncedAt: (stamp: string) => `Updated ${stamp}`,
    notConnected: "Not connected",
    loading: "Loading",
    vsLastWeekday: (weekday: string) => `vs. last ${weekday}`,
    vsPrevWeek: "vs. previous week",
    viewSales: "View sales",
    viewTeam: "View team",
  },
  home: {
    title: "Home",
    greeting: (part, name) =>
      `${part === "morning" ? "Good morning" : part === "afternoon" ? "Good afternoon" : "Good evening"}, ${name}`,
    notifications: (n) => (n === 0 ? "Notifications" : `Notifications, ${n} new`),
    netSalesOf: (day) => `Net sales ${day}`,
    today: "today",
    yesterday: "yesterday",
    last7: "Last 7 days",
    chartLabel: "Net sales for the last 7 days",
    avgTicket: "Average ticket",
    netPerOrder: "net per order",
    orders: "Orders",
    customers: (total, fresh) => `${total} customers · ${fresh} new`,
    customersUnknown: "no customer count",
    onShiftNow: (n) => (n === 1 ? "1 on shift now" : `${n} on shift now`),
    nobodyOnShift: "Nobody on shift now",
    laborTitle: (day) => `Sales vs. payroll · ${day}`,
    net: "Net sales",
    payroll: "Payroll",
    laborPct: "Labor",
    overTarget: "Over target",
    withinTarget: "Within target",
    laborFormula: "Labor cost for the day",
    target: (p) => `Target ${p}`,
    noLabor: "No payroll recorded for this day.",
    byChannel: "By channel",
    toReview: "To review",
    nothingToReview: "Nothing pending. All good.",
    noSales: "No sales imported for this location yet.",
    lowStock: (item) => `${item} below minimum`,
    missingClockOut: (name) => `${name} did not clock out`,
  },
  channels: {
    in_store: "In-store",
    doordash: "DoorDash",
    ubereats: "Uber Eats",
    grubhub: "Grubhub",
  },
  sales: {
    title: "Sales",
    period: "Period",
    week: "Week",
    day: "Day",
    weekRange: (range) => `Week ${range}`,
    weekChart: "Net sales by day of the week",
    best: (day) => `The best day was ${day}`,
    orders: "Orders",
    avgTicket: "Avg. ticket",
    bestDay: "Best day",
    customers: "Customers",
    identified: (n) => `${n} identified`,
    newC: "new",
    returning: "returning",
    noCustomerData: "Square did not send customer counts for this period.",
    byDay: "By day",
    perTicket: (t) => `${t} per ticket`,
    dayDetail: "Day detail",
    gross: "Gross sales",
    discounts: "Discounts",
    refunds: "Refunds",
    tips: "Tips",
    tax: "Tax",
    tipsTaxNote: "Tips and sales tax are not income.",
    noSales: "No sales imported yet.",
    noSalesBody: "When Square sends the day it shows up here. Glendale and Avondale always stay separate.",
    noDay: "No report this day.",
    byLocation: "By location",
    netSales: "Net sales",
    previous: "Previous period",
    next: "Next period",
  },
  team: {
    title: "Team",
    onShiftNow: "On shift now",
    workedToday: (h) => `${h} worked today`,
    since: (t) => `since ${t}`,
    nobody: "Nobody has clocked in.",
    weekHours: "Hours this week",
    payEstimate: "Estimated pay",
    missingOut: (name) => `${name} did not clock out`,
    missingOutNote: (when) => `Missing clock-out · ${when} · request a fix in Chilakil Team`,
    hoursByPerson: "Hours by person",
    line40: "The line marks 40 h",
    overtime: (name, h) => `${name}: ${h} overtime`,
    nobodyOver: "Nobody is over 40 h",
    noHours: "No hours synced yet.",
    noHoursBody: "Sync to pull the Sunday–Saturday period. Glendale and Avondale stay separate.",
    notConnected: "Chilakil Team is not connected.",
    notConnectedBody: "The Team key is missing in Vercel. Hours are read-only.",
    payNote: "Estimated pay excludes overtime, tips and taxes.",
    periodDetail: "Period detail",
    pending: "Pending",
    approved: "Approved",
    sync: "Sync",
    syncing: "Syncing…",
    readOnly: "Read-only: corrections are made in Chilakil Team.",
    hours: "Hours",
    basePay: "Base pay",
    laborPct: "Labor %",
    noSquare: "No Square sales on file for these dates",
    squareHint: (gross, days) => `${gross} gross · ${days}`,
    daysAll: (n) => `${n} days`,
    daysSome: (have, of) => `${have} of ${of} days on file`,
    baseNote: "Base pay excludes overtime, tips and taxes.",
    cashVsEstimate: (paid: string, estimate: string) => `Paid ${paid} · estimate ${estimate}`,
    cashLaborNote: "Labor % uses the recorded cash, instead of hours × rate, when that person has a payment for the week.",
    approvalBoth: "This approval covers both locations.",
    rateLine: (h, rate) => `${h} h · current rate ${rate}/h`,
    ratesApplied: (rates) => `Rates applied ${rates}`,
    openShifts: (n) => (n === 1 ? "Open shift · not counted" : `${n} open shifts · not counted`),
    punches: "Punches",
    openShift: "Open shift",
    notCounted: "not counted",
    clockInAt: (t) => `clock in ${t}`,
    breakAt: (t) => `Break ${t}`,
    hoursByDay: "Hours by day",
    noHoursDay: "no hours",
    unpaidBreak: (m) => `${m} min unpaid break, already deducted.`,
    breaksNotRecorded: "Break times were not recorded.",
    synced: "Synced",
    syncFailed: "Couldn't sync hours.",
    payPeriod: "Pay period",
    sunSat: "Sunday to Saturday · each location on its own.",
  },
  more: {
    title: "More",
    owner: "Owner",
    salesDelivery: "Sales & delivery",
    kitchen: "Kitchen & costs",
    customers: "Customers & marketing",
    team: "Team",
    books: "Accounting",
    connected: "Connected apps",
    connectedYes: "Connected",
    connectedNo: "Not yet",
    language: "Language",
    refresh: "Refresh app",
    refreshing: "Refreshing…",
    signOut: "Sign out",
    scopeAll: "Glendale restaurant · Avondale trailer",
    bothLocations: "Glendale and Avondale",
    modules: {
      "/dashboard": "Home",
      "/sales": "Sales",
      "/doordash": "DoorDash",
      "/ubereats": "Uber Eats",
      "/grubhub": "Grubhub",
      "/expenses": "Expenses",
      "/food-cost": "Food cost",
      "/inventory": "Inventory",
      "/menu": "Menu & recipes",
      "/messages": "Messages",
      "/reviews": "Reviews",
      "/marketing": "Marketing",
      "/employees": "Team & hours",
      "/assistant": "Assistant",
      "/accounting": "Accounting",
    },
  },
  faceId: {
    enable: "Turn on Face ID",
    body: "Sign in with your face next time. Your password stays as a backup.",
    waiting: "Waiting for Face ID…",
    on: "Face ID is on",
    onBody: "Next time you can sign in with Face ID. Your password still works.",
    unsupported: "This browser cannot use Face ID.",
    notStarted: "Face ID setup did not start.",
    notSaved: "Face ID could not be saved.",
    cancelled: "Face ID was cancelled.",
    already: "This iPhone already has Face ID for Chilakil.",
    failed: "Face ID could not be turned on.",
  },
  stock: {
    title: (place) => `Inventory · ${place}`,
    note: (out, low) => `${out} out · ${low} running low`,
  },
  weekdaysShort: ["S", "M", "T", "W", "T", "F", "S"],
  ...EXTRA.en,
};

export const DICTS: Record<Lang, Dict> = { es, en };

export function dict(lang: Lang): Dict {
  return DICTS[lang];
}

export function scopeName(lang: Lang, scope: LocationScope): string {
  const d = DICTS[lang].scope;
  return scope === "all" ? d.combined : d[scope];
}

function utcNoon(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
}

/** "lunes" / "Monday" for an ISO date. */
export function weekdayName(lang: Lang, iso: string): string {
  return new Intl.DateTimeFormat(intlLocale(lang), { weekday: "long", timeZone: "UTC" }).format(utcNoon(iso));
}

/** "lun" / "Mon". */
export function weekdayShortName(lang: Lang, iso: string): string {
  return new Intl.DateTimeFormat(intlLocale(lang), { weekday: "short", timeZone: "UTC" })
    .format(utcNoon(iso))
    .replace(".", "");
}

/** Day of month, "30". */
export function dayOfMonth(iso: string): string {
  return String(Number(iso.split("-")[2]));
}

/** "dom 22 – sáb 28 nov" / "Sun 22 – Sat 28 Nov". */
export function rangeLabel(lang: Lang, start: string, end: string): string {
  const month = new Intl.DateTimeFormat(intlLocale(lang), { month: "short", timeZone: "UTC" })
    .format(utcNoon(end))
    .replace(".", "");
  return `${weekdayShortName(lang, start)} ${dayOfMonth(start)} – ${weekdayShortName(lang, end)} ${dayOfMonth(end)} ${month}`;
}

/** "lunes 30 nov" / "Monday, Nov 30". */
export function longDayLabel(lang: Lang, iso: string): string {
  return new Intl.DateTimeFormat(intlLocale(lang), {
    weekday: "long",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  })
    .format(utcNoon(iso))
    .replace(".", "")
    .replace(" de ", " ");
}

/** "7:12 a. m." / "7:12 AM" in Phoenix. */
export function timeLabel(lang: Lang, date: Date): string {
  return new Intl.DateTimeFormat(intlLocale(lang), {
    timeZone: "America/Phoenix",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

/** "hace 5 min" / "5m ago". */
export function relativeAgo(lang: Lang, dt: Date, now = new Date()): string {
  const t = DICTS[lang].ui;
  const mins = Math.round((now.getTime() - dt.getTime()) / 60_000);
  if (mins < 1) return t.justNow;
  if (mins < 60) return t.minutesAgo(mins);
  const hours = Math.round(mins / 60);
  if (hours < 24) return t.hoursAgo(hours);
  return t.daysAgo(Math.round(hours / 24));
}

/** "vie 6 dic" / "Fri, Dec 6". */
export function shortDate(lang: Lang, iso: string): string {
  return new Intl.DateTimeFormat(intlLocale(lang), {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  })
    .format(utcNoon(iso))
    .replace(/\./g, "");
}

export function expenseCategoryName(lang: Lang, category: string): string {
  const map = DICTS[lang].categories;
  return category in map ? map[category as keyof typeof map] : category;
}

export function platformName(lang: Lang, platform: string): string {
  const map = DICTS[lang].platforms;
  return platform in map ? map[platform as keyof typeof map] : platform;
}

export function placeTitle(lang: Lang, id: string): string {
  const t = DICTS[lang].ui;
  if (id === "avondale") return t.avondalePlace;
  if (id === "glendale") return t.glendalePlace;
  return id;
}

export function inventoryGroupName(lang: Lang, label: string): string {
  const groups = DICTS[lang].inventory.groups;
  return label in groups ? groups[label as keyof typeof groups] : label;
}

/** "2 dic, 7:12 a. m." / "Dec 2, 7:12 AM" in Phoenix. */
export function stampLabel(lang: Lang, date: Date): string {
  return new Intl.DateTimeFormat(intlLocale(lang), {
    timeZone: "America/Phoenix",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  })
    .format(date)
    .replace(".", "");
}
