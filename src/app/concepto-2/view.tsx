"use client";

import Link from "next/link";
import { togglePresentation } from "./presentation-action";
import { useRef, useState } from "react";
import { Home, ChartNoAxesColumn, Users, Grid2X2, Ellipsis, X } from "lucide-react";
import type { SalesView, LocationDay } from "@/lib/sales-view";
import { phoenixSunday, shiftIsoDate } from "@/lib/dates";
import type { LocationScope } from "@/lib/location";
import styles from "./view.module.css";

const money = (n: number | null | undefined) => n == null ? "—" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(n);
const formatDate = (iso: string, locale: string) => new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
const formatWeekday = (iso: string, locale: string) => new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));

export function ConceptOwner({ view, presentation = false, initialLanguage = "es" }: { view: SalesView; presentation?: boolean; initialLanguage?: "es" | "en" }) {
  const options = useRef<HTMLDialogElement>(null);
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
  const [screen, setScreen] = useState<"home" | "sales">("home");
  const [period, setPeriod] = useState<"day" | "week">("day");
  const ids = scope === "all" ? (["glendale", "avondale"] as const) : [scope];
  const start = phoenixSunday(view.today);
  const dates = Array.from({ length: 7 }, (_, i) => shiftIsoDate(start, i));
  const activeDate = screen === "home" ? view.yesterdayDate : view.featuredDate;
  const rows = screen === "sales" && period === "week"
    ? view.history.filter(row => row.date >= start && row.date <= view.today)
    : view.history.filter(row => row.date === activeDate);
  const title = screen === "home" ? t("Inicio", "Home") : t("Ventas", "Sales");

  return <div className={styles.root} lang={language}>
    <div className={styles.preview}>{t("Concepto 2 · Vista previa", "Concept 2 · Preview")} {!presentation && <Link href="/dashboard">{t("Volver a Owner", "Back to Owner")}</Link>}</div>
    <header className={styles.header}>
      <div className={styles.toolbar}>
        <p className={styles.eyebrow}>CHILAKIL OWNER</p>
        {presentation && <span className={styles.demoBadge} role="status">{t("Demo · Datos ficticios", "Demo · Sample data")}</span>}
        <button type="button" className={styles.optionsTrigger} aria-haspopup="dialog" aria-label={t("Opciones", "Options")} onClick={() => options.current?.showModal()}><Ellipsis size={22} aria-hidden="true" /></button>
        <dialog ref={options} className={styles.optionsDrawer} aria-labelledby="owner-options-title" onClick={event => {
          if (event.target === event.currentTarget) options.current?.close();
        }}>
          <div className={styles.drawerContent}>
            <div className={styles.drawerHeader}>
              <h2 id="owner-options-title">{t("Opciones", "Options")}</h2>
              <button type="button" className={styles.optionsTrigger} aria-label={t("Cerrar opciones", "Close options")} onClick={() => options.current?.close()}><X size={22} aria-hidden="true" /></button>
            </div>
            <p className={styles.drawerLabel}>{t("Idioma", "Language")}</p>
            <div className={styles.language} role="group" aria-label={t("Idioma", "Language")}>
              <button type="button" aria-pressed={language === "es"} onClick={() => chooseLanguage("es")}>Español</button>
              <button type="button" aria-pressed={language === "en"} onClick={() => chooseLanguage("en")}>English</button>
            </div>
            <form action={togglePresentation}><button className={styles.presentation} type="submit">{presentation ? t("Salir del modo presentación", "Exit presentation mode") : t("Activar modo presentación", "Enable presentation mode")}</button></form>
            {presentation && <p>{t("Solo Inicio y Ventas disponibles en la demostración.", "Only Home and Sales are available in the demo.")}</p>}
          </div>
        </dialog>
      </div>
      <h1>{screen === "home" ? t("Tu negocio, al día", "Your business at a glance") : title}</h1>
      <div className={styles.segment} role="group" aria-label={t("Local", "Location")}>
        {(["glendale", "avondale", "all"] as const).map(id => <button key={id} aria-pressed={scope === id} onClick={() => setScope(id)}>{id === "all" ? t("Todos", "All") : id === "glendale" ? "Glendale" : "Avondale"}</button>)}
      </div>
      {screen === "sales" && <div className={styles.period} role="group" aria-label={t("Periodo", "Period")}><button aria-pressed={period === "day"} onClick={() => setPeriod("day")}>{t("Día", "Day")}</button><button aria-pressed={period === "week"} onClick={() => setPeriod("week")}>{t("Semana", "Week")}</button></div>}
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
    </header>
    <main className={styles.body}>
      {screen === "home" ? <>
        <section className={styles.card}><h2>{t("Ventas vs. nómina", "Sales vs. payroll")}</h2><p>{t("Comparación pendiente", "Comparison pending")}</p><p className={styles.muted}>{t("Falta vincular el costo completo de nómina al mismo periodo de ventas.", "Full payroll costs still need to be linked to the same sales period.")}</p>{!presentation && <Link className={styles.action} href="/employees">{t("Consultar horas de Team", "View Team hours")}</Link>}</section>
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
    </main>
    <nav className={styles.nav} aria-label={t("Secciones de Owner", "Owner sections")}><button aria-current={screen === "home" ? "page" : undefined} onClick={() => setScreen("home")}><Home size={20}/>{t("Inicio", "Home")}</button><button aria-current={screen === "sales" ? "page" : undefined} onClick={() => setScreen("sales")}><ChartNoAxesColumn size={20}/>{t("Ventas", "Sales")}</button>{presentation ? <><button disabled title={t("Próximamente en la demostración", "Coming soon in the demo")}><Users size={20}/>{t("Equipo", "Team")}</button><button disabled title={t("Próximamente en la demostración", "Coming soon in the demo")}><Grid2X2 size={20}/>{t("Más", "More")}</button></> : <><Link href="/employees"><Users size={20}/>{t("Equipo", "Team")}</Link><Link href="/more"><Grid2X2 size={20}/>{t("Más", "More")}</Link></>}</nav>
  </div>;
}

function Bars({ rows, locale }: { locale: string; rows: { date: string; value: number | null }[] }) {
  const dateLabel = (iso: string) => formatDate(iso, locale);
  const weekday = (iso: string) => formatWeekday(iso, locale);
  const max = Math.max(1, ...rows.map(row => Math.abs(row.value ?? 0)));
  return <div className={styles.chart} aria-label={locale === "en-US" ? "Net sales by day" : "Ventas netas por día"}>{rows.map(row => <div className={styles.barColumn} key={row.date} title={`${dateLabel(row.date)}: ${money(row.value)}`}><span className={styles.barValue}>{row.value == null ? "—" : new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }).format(row.value)}</span><div className={styles.barTrack}><div className={styles.bar} style={{ height: row.value == null || row.value === 0 ? 0 : `${Math.max(3, Math.abs(row.value) / max * 100)}%`, background: row.value != null && row.value < 0 ? "#C4321F" : undefined }}/></div><span>{weekday(row.date).slice(0,1).toUpperCase()}</span><span className={styles.srOnly}>{dateLabel(row.date)}: {money(row.value)}</span></div>)}</div>;
}
