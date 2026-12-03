"use client";

import Link from "next/link";
import { togglePresentation } from "./presentation-action";
import { useState, useTransition } from "react";
import { readCurrentTeamHours } from "./hours-action";
import { Home, ChartNoAxesColumn, Users, Grid2X2, Ellipsis, X } from "lucide-react";
import type { SalesView, LocationDay } from "@/lib/sales-view";
import { phoenixSunday, shiftIsoDate } from "@/lib/dates";
import type { LocationScope } from "@/lib/location";
import styles from "./view.module.css";

const money = (n: number | null | undefined) => n == null ? "—" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(n);
const formatDate = (iso: string, locale: string) => new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
const formatPayrollDate = (date: Date, locale: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale, options).formatToParts(date).map(({ type, value }) =>
    type === "month" ? value.charAt(0).toLocaleUpperCase(locale) + value.slice(1) : value,
  ).join("");
const formatPayrollDay = (iso: string, locale: string) =>
  formatPayrollDate(new Date(`${iso}T12:00:00Z`), locale, { month: "short", day: "numeric", timeZone: "UTC" });
const formatPayrollTimestamp = (iso: string, locale: string) =>
  formatPayrollDate(new Date(iso), locale, { timeZone: "America/Phoenix", dateStyle: "medium", timeStyle: "short" });
const formatWeekday = (iso: string, locale: string) => new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));

type TeamHours = {
  latestSyncedAt: string | null;
  stale: boolean;
  periods: { start: string; end: string; locations: {
    id: string; hours: number; estimate: number;
    employees: { id: string; name: string; hours: number; open: number }[];
  }[] }[];
};

export function ConceptOwner({ view, presentation = false, initialLanguage = "es", hours }: { view: SalesView; presentation?: boolean; initialLanguage?: "es" | "en"; hours: TeamHours | null }) {
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [language, setLanguage] = useState(initialLanguage);
  const locale = language === "en" ? "en-US" : "es-US";
  const dateLabel = (iso: string) => formatDate(iso, locale);
  const weekday = (iso: string) => formatWeekday(iso, locale);
  const t = (es: string, en: string) => language === "es" ? es : en;
  const chooseLanguage = (next: "es" | "en") => {
    setLanguage(next);
    document.cookie = `chilakil-language=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
  };
  const [scope, setScope] = useState<LocationScope>("glendale");
  const [selectedWeek, setSelectedWeek] = useState("");
  const [selectedScreen, setScreen] = useState<"home" | "sales" | "team">("home");
  const screen = presentation && selectedScreen === "team" ? "home" : selectedScreen;
  const [checkedHours, setCheckedHours] = useState<Awaited<ReturnType<typeof readCurrentTeamHours>>>();
  const [checkingHours, startHoursCheck] = useTransition();
  const refreshHours = () => {
    if (checkingHours) return;
    startHoursCheck(async () => {
      const result = await readCurrentTeamHours().catch(() => null);
      setCheckedHours(result);
    });
  };
  const openTeam = () => {
    setScreen("team");
    refreshHours();
  };
  const [period, setPeriod] = useState<"day" | "week">("day");
  const ids = scope === "all" ? (["glendale", "avondale"] as const) : [scope];
  const start = phoenixSunday(view.today);
  const dates = Array.from({ length: 7 }, (_, i) => shiftIsoDate(start, i));
  const activeDate = screen === "home" ? view.yesterdayDate : view.featuredDate;
  const rows = screen === "sales" && period === "week"
    ? view.history.filter(row => row.date >= start && row.date <= view.today)
    : view.history.filter(row => row.date === activeDate);
  const title = screen === "home" ? t("Inicio", "Home") : screen === "team" ? t("Horas del equipo", "Team hours") : t("Ventas", "Sales");

  return <div className={styles.root} lang={language}>
    <div className={styles.preview}>{t("Concepto 2 · Vista previa", "Concept 2 · Preview")} {!presentation && <Link href="/dashboard">{t("Volver a Owner", "Back to Owner")}</Link>}</div>
    <header className={styles.header}>
      <div className={styles.toolbar} onKeyDown={event => {
        if (event.key === "Escape" && optionsOpen) {
          setOptionsOpen(false);
          event.currentTarget.querySelector<HTMLButtonElement>("#owner-options-trigger")?.focus();
        }
      }}>
        {!optionsOpen && <p className={styles.eyebrow}>CHILAKIL OWNER</p>}
        {!optionsOpen && presentation && <span className={styles.demoBadge} role="status">{t("Demo · Datos ficticios", "Demo · Sample data")}</span>}
        <div className={styles.quickOptions} id="owner-quick-options" hidden={!optionsOpen} role="group" aria-label={t("Opciones", "Options")}>
          <button type="button" aria-pressed={language === "es"} onClick={() => chooseLanguage("es")}>Español</button>
          <button type="button" aria-pressed={language === "en"} onClick={() => chooseLanguage("en")}>English</button>
          <form action={togglePresentation}><button type="submit" aria-pressed={presentation} aria-label={presentation ? t("Salir del modo presentación", "Exit presentation mode") : t("Activar modo presentación", "Enable presentation mode")}>Demo</button></form>
        </div>
        <button id="owner-options-trigger" type="button" className={styles.optionsTrigger} aria-expanded={optionsOpen} aria-controls="owner-quick-options" aria-label={optionsOpen ? t("Cerrar opciones", "Close options") : t("Opciones", "Options")} onClick={() => setOptionsOpen(open => !open)}>{optionsOpen ? <X size={22} aria-hidden="true" /> : <Ellipsis size={22} aria-hidden="true" />}</button>
      </div>
      {optionsOpen && presentation && <p className={styles.demoBadge} role="status">{t("Demo · Datos ficticios", "Demo · Sample data")}</p>}
      <h1>{screen === "home" ? t("Tu negocio, al día", "Your business at a glance") : title}</h1>
      <div className={styles.segment} role="group" aria-label={t("Local", "Location")}>
        {(["glendale", "avondale", "all"] as const).map(id => <button key={id} aria-pressed={scope === id} onClick={() => setScope(id)}>{id === "all" ? t("Todos", "All") : id === "glendale" ? "Glendale" : "Avondale"}</button>)}
      </div>
      {screen === "sales" && <div className={styles.period} role="group" aria-label={t("Periodo", "Period")}><button aria-pressed={period === "day"} onClick={() => setPeriod("day")}>{t("Día", "Day")}</button><button aria-pressed={period === "week"} onClick={() => setPeriod("week")}>{t("Semana", "Week")}</button></div>}
      {screen === "team" ? <p className={styles.caption}>{t("Domingo a sábado · hora de Arizona", "Sunday to Saturday · Arizona time")}</p> : <>
      <p className={styles.caption}>{screen === "sales" && period === "week" ? `${dateLabel(start)} – ${dateLabel(shiftIsoDate(start, 6))} · ${t("dom a sáb · hasta hoy", "Sun–Sat · through today")}` : activeDate ? `${screen === "home" ? t("Ayer", "Yesterday") : view.featuredIsToday ? t("Hoy", "Today") : t("Último día importado", "Latest imported day")} · ${dateLabel(activeDate)}` : t("Sin ventas importadas", "No imported sales")}</p>
      {scope === "all" && <p className={styles.caption}>{t("Glendale y Avondale se muestran por separado.", "Glendale and Avondale are shown separately.")}</p>}
      {ids.map(id => {
        const index = view.scopeIds.indexOf(id);
        const days = rows.map(row => row.days[index]).filter((d): d is LocationDay => d != null);
        const net = days.length ? days.reduce((s,d) => s + d.netSales, 0) : null;
        const orders = days.length ? days.reduce((s,d) => s + d.orderCount, 0) : null;
        const sample = days.some(d => d.sample);
        return <section key={id} className={styles.hero} aria-label={`${t("Resumen de", "Summary for")} ${id}`}>
          <p>{t("Ventas netas", "Net sales")} · {id === "glendale" ? "Glendale" : "Avondale"}</p>
          <strong className={styles.total}>{money(net)}</strong>
          {sample && <p className={styles.sample}>{t("Datos de ejemplo", "Sample data")}</p>}
          {!days.length && <p className={styles.caption}>{t("Pendiente de importar ventas para este periodo.", "Sales for this period have not been imported.")}</p>}
          {period === "week" && screen === "sales" && <p className={styles.caption}>{days.length} {t("días importados · el total incluye solo esos días", "imported days · total includes only these days")}</p>}
          <dl className={styles.stats}><div><dt>{t("Ticket promedio neto", "Average net ticket")}</dt><dd>{money(orders && net != null ? net / orders : null)}</dd></div><div><dt>{t("Pedidos", "Orders")}</dt><dd>{orders ?? "—"}</dd></div></dl>
        </section>;
      })}
      </>}
    </header>
    <main className={styles.body}>
      {screen === "team" && !presentation ? (() => {
        const savedPeriods = hours?.periods ?? [];
        const weeks = checkedHours
          ? [checkedHours.period, ...savedPeriods.filter(item => item.start !== checkedHours.period.start)]
          : savedPeriods;
        const week = weeks.find(item => item.start === selectedWeek) ?? weeks[0];
        const checkedAt = week && checkedHours?.period.start === week.start ? checkedHours.checkedAt : null;
        return <>
          {checkedHours === null && !checkingHours && <p className={styles.card} role="status">{t("No se pudo consultar Chilakil Team. Se muestran las horas guardadas disponibles.", "Could not reach Chilakil Team. Showing any saved hours.")}</p>}
          {checkedHours === undefined && !checkingHours && (!hours || hours.stale) && <p className={styles.card} role="status">{hours ? t("La última sincronización falló. Se muestran los últimos datos guardados.", "The latest sync failed. Showing the last saved data.") : t("No se pudieron cargar las horas.", "Could not load team hours.")}</p>}
          <section className={styles.card}>
            {week ? <label>{t("Semana de nómina", "Pay week")}<select className={styles.weekSelect} value={week.start} onChange={event => setSelectedWeek(event.target.value)}>
              {weeks.map(item => <option key={item.start} value={item.start}>{formatPayrollDay(item.start, locale)} – {formatPayrollDay(item.end, locale)}, {item.end.slice(0, 4)}</option>)}
            </select></label> : <p>{t("Todavía no hay semanas sincronizadas.", "No weeks have synced yet.")}</p>}
            {checkedAt && <p className={styles.muted}>{t("Consultado en Team", "Checked in Team")}: {formatPayrollTimestamp(checkedAt, locale)}</p>}
            {!checkedAt && hours?.latestSyncedAt && <p className={styles.muted}>{t("Última sincronización", "Last sync")}: {formatPayrollTimestamp(hours.latestSyncedAt, locale)}</p>}
            <button type="button" className={styles.action} onClick={refreshHours} disabled={checkingHours}>{checkingHours ? t("Consultando Team…", "Checking Team…") : t("Actualizar semana actual", "Refresh current week")}</button>
          </section>
          {week && ids.map(id => {
            const block = week.locations.find(location => location.id === id);
            const formatHours = (value: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value);
            return <section className={styles.card} key={id}>
              <h2>{id === "glendale" ? "Glendale" : "Avondale"}</h2>
              {block ? <>
                <strong className={styles.hoursTotal}>{formatHours(block.hours)} h</strong>
                <p className={styles.muted}>{t("Pago bruto estimado", "Estimated gross pay")}: {money(block.estimate)}</p>
                {block.employees.map(person => <div className={styles.line} key={person.id}><span>{person.name}{person.open > 0 && <small>{person.open} · {t("Turnos abiertos", "Open shifts")}</small>}</span><strong>{formatHours(person.hours)} h</strong></div>)}
              </> : <p className={styles.muted}>{t("Sin horas registradas para este local y semana.", "No hours on file for this location and week.")}</p>}
            </section>;
          })}
          {week && <p className={styles.footnote}>{t("Solo lectura. Las horas excluyen turnos abiertos. El pago estimado no incluye horas extra, propinas ni impuestos.", "Read only. Hours exclude open shifts. Estimated pay excludes overtime, tips, and taxes.")}</p>}
        </>;
      })() : <>
      {screen === "home" ? <>
        <section className={styles.card}><h2>{t("Ventas vs. nómina", "Sales vs. payroll")}</h2><p>{t("Comparación pendiente", "Comparison pending")}</p><p className={styles.muted}>{t("Falta vincular el costo completo de nómina al mismo periodo de ventas.", "Full payroll costs still need to be linked to the same sales period.")}</p>{!presentation && <button type="button" className={styles.action} onClick={openTeam}>{t("Consultar horas de Team", "View Team hours")}</button>}</section>
        <section className={styles.card}><h2>Food Cost</h2><p className={styles.muted}>{t("Recetas, prueba de precios y punto de equilibrio con datos ficticios.", "Recipes, price simulator and break-even with sample data.")}</p><Link className={styles.action} href="/concepto-2?vista=food-cost" prefetch={false}>{t("Abrir demo de Food Cost", "Open Food Cost demo")}</Link></section>
        {ids.map(id => {
          const index = view.scopeIds.indexOf(id);
          const recent = view.last7.map(row => ({ date: row.date, value: view.history.find(h => h.date === row.date)?.days[index]?.netSales ?? null }));
          return <section className={styles.card} key={id}><h2>{t("Últimos 7 días", "Last 7 days")} · {id === "glendale" ? "Glendale" : "Avondale"}</h2><p className={styles.muted}>{t("Ventas netas", "Net sales")} · {t("hasta hoy", "through today")}</p><Bars locale={locale} rows={recent}/></section>;
        })}
      </> : <>
        {period === "week" && ids.map(id => <section className={styles.card} key={id}><h2>{t("Esta semana", "This week")} · {id === "glendale" ? "Glendale" : "Avondale"}</h2><Bars locale={locale} rows={dates.map(date => ({ date, value: view.history.find(row => row.date === date)?.days[view.scopeIds.indexOf(id)]?.netSales ?? null }))}/></section>)}
        <section className={styles.card}><h2>{t("Por día", "By day")}</h2>{rows.length ? rows.map(row => <div key={row.date} className={styles.line}><span>{weekday(row.date)} {dateLabel(row.date)}</span><div>{ids.map(id => {
          const day = row.days[view.scopeIds.indexOf(id)];
          return <p key={id}>{scope === "all" ? `${id === "glendale" ? "Glendale" : "Avondale"} · ` : ""}{money(day?.netSales)}{day?.sample ? t(" · Ejemplo", " · Sample") : ""}</p>;
        })}</div></div>) : <p className={styles.muted}>{t("Sin datos para este periodo.", "No data for this period.")}</p>}</section>
      </>}
      {ids.map(id => {
        const index = view.scopeIds.indexOf(id);
        const day = view.history.find(row => row.date === activeDate)?.days[index];
        if (screen === "sales" && period === "week") return null;
        const channels = [[t("En local", "In store"), day?.inStoreGross, day?.inStoreOrders],["DoorDash", day?.doorDashGross, day?.doorDashOrders],["Uber Eats", day?.uberEatsGross, day?.uberEatsOrders],["Grubhub", day?.grubhubGross, day?.grubhubOrders]] as const;
        return <section className={styles.card} key={id}><h2>{t("Por canal", "By channel")} · {id === "glendale" ? "Glendale" : "Avondale"}</h2><p className={styles.muted}>{t("Ventas brutas", "Gross sales")} · {activeDate ? dateLabel(activeDate) : t("sin fecha", "no date")}</p>{day?.sample && <p>{t("Datos de ejemplo", "Sample data")}</p>}{channels.map(([label,value,count]) => <div className={styles.line} key={label}><span>{label}<small>{count == null ? t("Pedidos no reportados", "Orders not reported") : `${count} ${t("pedidos", "orders")}`}</small></span><strong>{money(value)}</strong></div>)}</section>;
      })}
      <p className={styles.footnote}>{presentation ? t("Datos ficticios para demostración", "Fictional demonstration data") : view.latestImportAt ? `${t("Última importación", "Last import")}: ${new Intl.DateTimeFormat(locale, { timeZone: "America/Phoenix", dateStyle: "medium", timeStyle: "short" }).format(new Date(view.latestImportAt))}` : t("No hay importaciones registradas.", "No imports recorded.")} · {t("Hora de Arizona. Los guiones indican datos pendientes.", "Arizona time. Dashes indicate pending data.")}</p>
      {view.anySample && <p className={styles.footnote}>{t("El historial contiene datos de ejemplo.", "History includes sample data.")}</p>}
      </>}
    </main>
    <nav className={styles.nav} aria-label={t("Secciones de Owner", "Owner sections")}><button aria-current={screen === "home" ? "page" : undefined} onClick={() => setScreen("home")}><Home size={20}/>{t("Inicio", "Home")}</button><button aria-current={screen === "sales" ? "page" : undefined} onClick={() => setScreen("sales")}><ChartNoAxesColumn size={20}/>{t("Ventas", "Sales")}</button>{presentation ? <><button disabled title={t("Próximamente en la demostración", "Coming soon in the demo")}><Users size={20}/>{t("Equipo", "Team")}</button><button disabled title={t("Próximamente en la demostración", "Coming soon in the demo")}><Grid2X2 size={20}/>{t("Más", "More")}</button></> : <><button type="button" aria-current={screen === "team" ? "page" : undefined} onClick={openTeam}><Users size={20}/>{t("Equipo", "Team")}</button><Link href="/more"><Grid2X2 size={20}/>{t("Más", "More")}</Link></>}</nav>
  </div>;
}

function Bars({ rows, locale }: { locale: string; rows: { date: string; value: number | null }[] }) {
  const dateLabel = (iso: string) => formatDate(iso, locale);
  const weekday = (iso: string) => formatWeekday(iso, locale);
  const max = Math.max(1, ...rows.map(row => Math.abs(row.value ?? 0)));
  return <div className={styles.chart} aria-label={locale === "en-US" ? "Net sales by day" : "Ventas netas por día"}>{rows.map(row => <div className={styles.barColumn} key={row.date} title={`${dateLabel(row.date)}: ${money(row.value)}`}><span className={styles.barValue}>{row.value == null ? "—" : new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }).format(row.value)}</span><div className={styles.barTrack}><div className={styles.bar} style={{ height: row.value == null || row.value === 0 ? 0 : `${Math.max(3, Math.abs(row.value) / max * 100)}%`, background: row.value != null && row.value < 0 ? "#C4321F" : undefined }}/></div><span>{weekday(row.date).slice(0,1).toUpperCase()}</span><span className={styles.srOnly}>{dateLabel(row.date)}: {money(row.value)}</span></div>)}</div>;
}
