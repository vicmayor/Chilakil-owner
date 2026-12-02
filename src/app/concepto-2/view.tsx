"use client";

import Link from "next/link";
import { togglePresentation } from "./presentation-action";
import { useState } from "react";
import { Home, ChartNoAxesColumn, Users, Grid2X2 } from "lucide-react";
import type { SalesView, LocationDay } from "@/lib/sales-view";
import { phoenixSunday, shiftIsoDate } from "@/lib/dates";
import type { LocationScope } from "@/lib/location";
import styles from "./view.module.css";

const money = (n: number | null | undefined) => n == null ? "—" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(n);
const dateLabel = (iso: string) => new Intl.DateTimeFormat("es-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
const weekday = (iso: string) => new Intl.DateTimeFormat("es-US", { weekday: "short", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));

export function ConceptOwner({ view, presentation = false }: { view: SalesView; presentation?: boolean }) {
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
  const title = screen === "home" ? "Inicio" : "Ventas";

  return <div className={styles.root} lang="es">
    <div className={styles.preview}>Concepto 2 · Vista previa {!presentation && <Link href="/dashboard">Volver a Owner</Link>}</div>
    <header className={styles.header}>
      <form action={togglePresentation}><button className={styles.presentation} type="submit">{presentation ? "Salir del modo presentación" : "Activar modo presentación"}</button></form>
      {presentation && <p className={styles.demoNotice} role="status">Modo presentación · Datos ficticios. Inicio y Ventas disponibles; las demás secciones permanecen bloqueadas.</p>}
      <p className={styles.eyebrow}>CHILAKIL OWNER</p>
      <h1>{screen === "home" ? "Tu negocio, al día" : title}</h1>
      <div className={styles.segment} role="group" aria-label="Local">
        {(["glendale", "avondale", "all"] as const).map(id => <button key={id} aria-pressed={scope === id} onClick={() => setScope(id)}>{id === "all" ? "Todos" : id === "glendale" ? "Glendale" : "Avondale"}</button>)}
      </div>
      {screen === "sales" && <div className={styles.period} role="group" aria-label="Periodo"><button aria-pressed={period === "day"} onClick={() => setPeriod("day")}>Día</button><button aria-pressed={period === "week"} onClick={() => setPeriod("week")}>Semana</button></div>}
      <p className={styles.caption}>{screen === "sales" && period === "week" ? `${dateLabel(start)} – ${dateLabel(shiftIsoDate(start, 6))} · dom a sáb · hasta hoy` : activeDate ? `${screen === "home" ? "Ayer" : view.featuredIsToday ? "Hoy" : "Último día importado"} · ${dateLabel(activeDate)}` : "Sin ventas importadas"}</p>
      {scope === "all" && <p className={styles.caption}>Glendale y Avondale se muestran por separado.</p>}
      {ids.map(id => {
        const index = view.scopeIds.indexOf(id);
        const days = rows.map(row => row.days[index]).filter((d): d is LocationDay => d != null);
        const net = days.length ? days.reduce((s,d) => s + d.netSales, 0) : null;
        const orders = days.length ? days.reduce((s,d) => s + d.orderCount, 0) : null;
        const sample = days.some(d => d.sample);
        return <section key={id} className={styles.hero} aria-label={`Resumen de ${id}`}>
          <p>Ventas netas · {id === "glendale" ? "Glendale" : "Avondale"}</p>
          <strong className={styles.total}>{money(net)}</strong>
          {sample && <p className={styles.sample}>Datos de ejemplo</p>}
          {!days.length && <p className={styles.caption}>Pendiente de importar ventas para este periodo.</p>}
          {period === "week" && screen === "sales" && <p className={styles.caption}>{days.length} días importados · el total incluye solo esos días</p>}
          <dl className={styles.stats}><div><dt>Ticket promedio neto</dt><dd>{money(orders && net != null ? net / orders : null)}</dd></div><div><dt>Pedidos</dt><dd>{orders ?? "—"}</dd></div></dl>
        </section>;
      })}
    </header>
    <main className={styles.body}>
      {screen === "home" ? <>
        <section className={styles.card}><h2>Ventas vs. nómina</h2><p>Comparación pendiente</p><p className={styles.muted}>Falta vincular el costo completo de nómina al mismo periodo de ventas.</p>{!presentation && <Link className={styles.action} href="/employees">Consultar horas de Team</Link>}</section>
        {ids.map(id => {
          const index = view.scopeIds.indexOf(id);
          const recent = view.last7.map(row => ({ date: row.date, value: view.history.find(h => h.date === row.date)?.days[index]?.netSales ?? null }));
          return <section className={styles.card} key={id}><h2>Últimos 7 días · {id === "glendale" ? "Glendale" : "Avondale"}</h2><p className={styles.muted}>Ventas netas · hasta hoy</p><Bars rows={recent}/></section>;
        })}
      </> : <>
        {period === "week" && ids.map(id => <section className={styles.card} key={id}><h2>Esta semana · {id === "glendale" ? "Glendale" : "Avondale"}</h2><Bars rows={dates.map(date => ({ date, value: view.history.find(row => row.date === date)?.days[view.scopeIds.indexOf(id)]?.netSales ?? null }))}/></section>)}
        <section className={styles.card}><h2>Por día</h2>{rows.length ? rows.map(row => <div key={row.date} className={styles.line}><span>{weekday(row.date)} {dateLabel(row.date)}</span><div>{ids.map(id => {
          const day = row.days[view.scopeIds.indexOf(id)];
          return <p key={id}>{scope === "all" ? `${id === "glendale" ? "Glendale" : "Avondale"} · ` : ""}{money(day?.netSales)}{day?.sample ? " · Ejemplo" : ""}</p>;
        })}</div></div>) : <p className={styles.muted}>Sin datos para este periodo.</p>}</section>
      </>}
      {ids.map(id => {
        const index = view.scopeIds.indexOf(id);
        const day = view.history.find(row => row.date === activeDate)?.days[index];
        if (screen === "sales" && period === "week") return null;
        const channels = [["En local", day?.inStoreGross, day?.inStoreOrders],["DoorDash", day?.doorDashGross, day?.doorDashOrders],["Uber Eats", day?.uberEatsGross, day?.uberEatsOrders],["Grubhub", day?.grubhubGross, day?.grubhubOrders]] as const;
        return <section className={styles.card} key={id}><h2>Por canal · {id === "glendale" ? "Glendale" : "Avondale"}</h2><p className={styles.muted}>Ventas brutas · {activeDate ? dateLabel(activeDate) : "sin fecha"}</p>{day?.sample && <p>Datos de ejemplo</p>}{channels.map(([label,value,count]) => <div className={styles.line} key={label}><span>{label}<small>{count == null ? "Pedidos no reportados" : `${count} pedidos`}</small></span><strong>{money(value)}</strong></div>)}</section>;
      })}
      <p className={styles.footnote}>{presentation ? "Datos ficticios para demostración" : view.latestImportAt ? `Última importación: ${new Intl.DateTimeFormat("es-US", { timeZone: "America/Phoenix", dateStyle: "medium", timeStyle: "short" }).format(new Date(view.latestImportAt))}` : "No hay importaciones registradas."} · Hora de Arizona. Los guiones indican datos pendientes.</p>
      {view.anySample && <p className={styles.footnote}>El historial contiene datos de ejemplo.</p>}
    </main>
    <nav className={styles.nav} aria-label="Secciones de Owner"><button aria-current={screen === "home" ? "page" : undefined} onClick={() => setScreen("home")}><Home size={20}/>Inicio</button><button aria-current={screen === "sales" ? "page" : undefined} onClick={() => setScreen("sales")}><ChartNoAxesColumn size={20}/>Ventas</button>{presentation ? <><button disabled title="Próximamente en la demostración"><Users size={20}/>Equipo</button><button disabled title="Próximamente en la demostración"><Grid2X2 size={20}/>Más</button></> : <><Link href="/employees"><Users size={20}/>Equipo</Link><Link href="/more"><Grid2X2 size={20}/>Más</Link></>}</nav>
  </div>;
}

function Bars({ rows }: { rows: { date: string; value: number | null }[] }) {
  const max = Math.max(1, ...rows.map(row => Math.abs(row.value ?? 0)));
  return <div className={styles.chart} aria-label="Ventas netas por día">{rows.map(row => <div className={styles.barColumn} key={row.date} title={`${dateLabel(row.date)}: ${money(row.value)}`}><span className={styles.barValue}>{row.value == null ? "—" : new Intl.NumberFormat("es-US", { notation: "compact", maximumFractionDigits: 1 }).format(row.value)}</span><div className={styles.barTrack}><div className={styles.bar} style={{ height: row.value == null || row.value === 0 ? 0 : `${Math.max(3, Math.abs(row.value) / max * 100)}%`, background: row.value != null && row.value < 0 ? "#C4321F" : undefined }}/></div><span>{weekday(row.date).slice(0,1).toUpperCase()}</span><span className={styles.srOnly}>{dateLabel(row.date)}: {money(row.value)}</span></div>)}</div>;
}
