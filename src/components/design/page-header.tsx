import type { ReactNode } from "react";
import { isCombinedScope, type LocationScope } from "@/lib/location";
import { dict } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { LocationSegmented } from "@/components/design/location-segmented";
import { SyncStatus } from "@/components/design/sync-status";

/**
 * Concepto 2 panel: black #141414, 36px bottom radius, title, location pill.
 * Pages that need a hero (Inicio, Ventas, Equipo) pass it as children.
 */
export async function PageHeader({
  title,
  subtitle,
  scope,
  syncLabel,
  syncAction,
  actions,
  hideScopeNote = false,
  hideScope = false,
  top,
  children,
}: {
  title?: ReactNode;
  subtitle?: string;
  scope: LocationScope;
  syncLabel?: string;
  syncAction?: ReactNode;
  actions?: ReactNode;
  hideScopeNote?: boolean;
  /** Screens that are not about one location (Más) skip the selector. */
  hideScope?: boolean;
  /** Replaces the title row (Inicio uses logo + greeting + bell). */
  top?: ReactNode;
  children?: ReactNode;
}) {
  const lang = await getLang();
  const t = dict(lang).scope;
  return (
    <header className="c2-panel rounded-b-[36px] bg-panel px-5 pb-[22px] pt-[max(1.25rem,calc(env(safe-area-inset-top)+0.75rem))] text-white md:px-8">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-[18px]">
        {top}
        {title ? (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.02em]">{title}</h1>
              {subtitle ? <p className="mt-0.5 text-sm text-panel-muted">{subtitle}</p> : null}
            </div>
            {actions ? <div className="shrink-0">{actions}</div> : null}
          </div>
        ) : null}
        {hideScope ? null : <LocationSegmented value={scope} lang={lang} />}
        {hideScope || hideScopeNote ? null : (
          <p className="-mt-2 text-xs text-panel-muted">
            {isCombinedScope(scope) ? t.combinedNote : t.singleNote}
          </p>
        )}
        {children}
        {syncLabel ? <SyncStatus label={syncLabel} action={syncAction} /> : null}
      </div>
    </header>
  );
}
