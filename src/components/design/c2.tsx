import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { CountUp } from "@/components/design/count-up";

/** Shared Concepto 2 pieces. Server components unless noted. */

export function delay(ms: number): CSSProperties {
  return { ["--d" as string]: `${ms}ms` } as CSSProperties;
}

/** Big centered figure in the panel: label, number that counts, change pill. */
export function PanelHero({
  label,
  value,
  format = "money",
  change,
  changeLabel,
  note,
}: {
  label: ReactNode;
  value: number | null;
  format?: "money" | "int";
  change?: number | null;
  changeLabel?: string;
  note?: ReactNode;
}) {
  return (
    <div className="pt-1 text-center">
      <div className="text-sm text-panel-muted">{label}</div>
      <div className="tabular mt-1 text-[52px] font-semibold leading-[1.1] tracking-[-0.03em]">
        {value == null ? "—" : <CountUp value={value} format={format} />}
      </div>
      {change != null && changeLabel ? <ChangePill change={change} label={changeLabel} /> : null}
      {note ? <div className="tabular mt-1 text-sm text-panel-soft">{note}</div> : null}
    </div>
  );
}

export function ChangePill({ change, label }: { change: number; label: string }) {
  const up = change >= 0;
  return (
    <span
      className={`c2-rise tabular mt-2 inline-block rounded-full bg-panel-2 px-3 py-[5px] text-[13px] ${
        up ? "text-good-on-panel" : "text-bad-on-panel"
      }`}
      style={delay(250)}
    >
      {formatChange(change)} {label}
    </span>
  );
}

export function formatChange(change: number): string {
  return `${change >= 0 ? "+" : "−"}${Math.abs(change * 100).toFixed(1)}%`;
}

/** Bar chart on the dark panel. The highlighted bar is yellow. */
export function PanelBars({
  bars,
  highlight,
  height = 72,
  label,
  showValues = false,
}: {
  bars: Array<{ key: string; label: string; value: number | null; valueLabel?: string }>;
  highlight: string | null;
  height?: number;
  label: string;
  showValues?: boolean;
}) {
  const max = Math.max(1, ...bars.map((bar) => bar.value ?? 0));
  return (
    <div
      role="img"
      aria-label={label}
      className="grid grid-cols-7 items-end gap-2.5"
      style={{ height: height + (showValues ? 52 : 24) }}
    >
      {bars.map((bar, index) => {
        const on = bar.key === highlight;
        return (
          <div key={bar.key} className="flex flex-col items-center gap-1.5">
            {showValues ? (
              <span
                className={`tabular whitespace-nowrap text-[11px] ${on ? "font-semibold text-chile" : "text-panel-muted"}`}
              >
                {bar.valueLabel ?? ""}
              </span>
            ) : null}
            <div
              className={`c2-bar w-full rounded-md ${on ? "bg-chile" : "bg-panel-3"}`}
              style={{
                ...delay(index * 50),
                maxWidth: 28,
                height: bar.value == null ? 4 : Math.max(4, Math.round((bar.value / max) * height)),
                opacity: bar.value == null ? 0.5 : 1,
              }}
            />
            <span className={`text-xs ${on ? "font-semibold text-chile" : "text-[#8a8a8a]"}`}>{bar.label}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Dark tile inside the panel (#232323, radius 22). */
export function PanelTile({
  label,
  value,
  note,
  delayMs = 0,
  small = false,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  delayMs?: number;
  small?: boolean;
}) {
  return (
    <div
      className={`c2-rise bg-panel-2 ${small ? "rounded-[18px] p-3" : "rounded-[22px] px-4 py-3.5"}`}
      style={delay(delayMs)}
    >
      <div className={`${small ? "text-xs" : "text-[13px]"} text-panel-soft`}>{label}</div>
      <div
        className={`tabular whitespace-nowrap font-semibold ${small ? "mt-1.5 text-[19px]" : "mt-2 text-2xl"}`}
      >
        {value}
      </div>
      {note ? <div className="text-xs text-panel-muted">{note}</div> : null}
    </div>
  );
}

/** Light area under the panel. */
export function Body({ children }: { children: ReactNode }) {
  return <main className="flex flex-col gap-3 px-5 pt-[22px] md:px-8">{children}</main>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mt-2 flex items-baseline justify-between gap-3">
      <h2 className="text-base font-semibold">{children}</h2>
      {action}
    </div>
  );
}

export function SectionLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-0 items-center text-sm text-muted">
      {children}
    </Link>
  );
}

/** White card, radius 22. */
export function WhiteCard({
  children,
  className = "",
  delayMs,
}: {
  children: ReactNode;
  className?: string;
  delayMs?: number;
}) {
  return (
    <div
      className={`rounded-[22px] bg-card ${delayMs != null ? "c2-rise" : ""} ${className}`}
      style={delayMs != null ? delay(delayMs) : undefined}
    >
      {children}
    </div>
  );
}

/** List inside a white card with dividers and staggered rows. */
export function ListCard({ children }: { children: ReactNode }) {
  return <ul className="rounded-[22px] bg-card px-4 py-1">{children}</ul>;
}

export function ListRow({
  index,
  href,
  leading,
  title,
  subtitle,
  trailing,
  chevron = false,
  minHeight = 64,
}: {
  index: number;
  href?: string;
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  trailing?: ReactNode;
  chevron?: boolean;
  minHeight?: number;
}) {
  const body = (
    <>
      {leading}
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium">{title}</span>
        {subtitle ? <span className="block text-[13px] text-muted">{subtitle}</span> : null}
      </span>
      {trailing}
      {chevron ? <ChevronRight size={16} className="shrink-0 text-muted" aria-hidden /> : null}
    </>
  );
  const cls = "flex items-center gap-3";
  return (
    <li
      className="c2-rise border-b border-[#f0f0f0] last:border-b-0"
      style={{ ...delay(150 + index * 70), minHeight }}
    >
      {href ? (
        <Link href={href} className={`c2-tap ${cls}`} style={{ minHeight }}>
          {body}
        </Link>
      ) : (
        <div className={cls} style={{ minHeight }}>
          {body}
        </div>
      )}
    </li>
  );
}

/** 44px round badge. Yellow for the first / highlighted row. */
export function RoundBadge({ children, on = false }: { children: ReactNode; on?: boolean }) {
  return (
    <span
      className={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-[13px] font-semibold text-ink ${
        on ? "bg-chile" : "bg-paper"
      }`}
    >
      {children}
    </span>
  );
}

export function Dot({ color, live = false }: { color: string; live?: boolean }) {
  return (
    <span
      aria-hidden
      className={`h-2.5 w-2.5 shrink-0 rounded-full ${live ? "c2-live" : ""}`}
      style={{ background: color }}
    />
  );
}

export function Footnote({ children }: { children: ReactNode }) {
  return <p className="px-1 pt-1 text-xs text-muted">{children}</p>;
}

export function EmptyCard({ title, body }: { title: string; body?: string }) {
  return (
    <div className="rounded-[22px] bg-card px-5 py-7 text-center">
      <p className="text-base font-semibold">{title}</p>
      {body ? <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{body}</p> : null}
    </div>
  );
}

/** Small "Glendale $x · Avondale $y" line under a combined figure. */
export function SplitLine({ parts }: { parts: Array<{ label: string; value: string }> }) {
  return (
    <div className="tabular flex flex-wrap justify-center gap-x-4 gap-y-1 text-[13px] text-panel-soft">
      {parts.map((part) => (
        <span key={part.label}>
          {part.label} <b className="font-semibold text-white">{part.value}</b>
        </span>
      ))}
    </div>
  );
}
