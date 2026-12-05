"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteSalesMapAction, saveSalesMapAction, syncSquareOrdersAction } from "@/app/actions/inventory-maps";
import { dict, type Lang } from "@/lib/i18n";
import type { LocationId } from "@/lib/location";
import { LOCATIONS } from "@/lib/location";

export function SalesMapEditor({
  lang,
  squareConnected,
  catalog,
  maps,
  unmapped,
}: {
  lang: Lang;
  squareConnected: boolean;
  catalog: Array<{ itemId: string; name: string; nameEn: string }>;
  maps: Array<{ id: string; squareName: string; itemId: string; unitsPerSale: number; itemName: string }>;
  unmapped: Array<{ locationId: LocationId; name: string; quantity: number }>;
}) {
  const t = dict(lang).inventory.suggestions;
  const router = useRouter();
  const [pending, start] = useTransition();
  const [squareName, setSquareName] = useState("");
  const [itemId, setItemId] = useState(catalog[0]?.itemId ?? "");
  const [units, setUnits] = useState("1");
  const [message, setMessage] = useState<string | null>(null);

  function save() {
    setMessage(null);
    start(async () => {
      const result = await saveSalesMapAction({ squareName, itemId, units });
      setMessage(result.ok ? t.mapSaved : t.mapInvalid);
      if (result.ok) setSquareName("");
      router.refresh();
    });
  }

  function remove(id: string) {
    setMessage(null);
    start(async () => {
      await deleteSalesMapAction(id);
      router.refresh();
    });
  }

  function syncSales() {
    setMessage(null);
    start(async () => {
      const result = await syncSquareOrdersAction();
      setMessage(!result.connected || !result.ok ? t.salesFailed : t.salesSynced);
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      {squareConnected ? (
        <button
          type="button"
          onClick={syncSales}
          disabled={pending}
          className="c2-tap inline-flex min-h-11 items-center rounded-full bg-ink px-4 text-sm font-semibold text-white disabled:opacity-60"
        >
          {pending ? t.syncingSales : t.syncSales}
        </button>
      ) : (
        <p className="text-sm leading-5">{t.salesMissing}</p>
      )}
      <p className="text-sm leading-5">{t.salesScope}</p>
      <p className="text-sm text-ink/70">{t.mapExample}</p>

      {unmapped.length > 0 ? (
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-muted">{t.unmapped}</p>
          <ul className="mt-2 space-y-1">
            {unmapped.map((row) => (
              <li key={`${row.locationId}-${row.name}`}>
                <button
                  type="button"
                  onClick={() => setSquareName(row.name)}
                  className="c2-tap flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl bg-white px-3 text-left text-sm"
                >
                  <span>
                    {LOCATIONS[row.locationId].shortName} · {row.name}
                  </span>
                  <span className="tabular text-muted">{Math.round(row.quantity)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="space-y-2 rounded-[22px] bg-white p-3">
        <p className="text-sm font-semibold">{t.mapLabel}</p>
        <label className="block text-xs text-muted">
          {t.mapSquare}
          <input
            value={squareName}
            onChange={(event) => setSquareName(event.target.value)}
            className="mt-1 min-h-11 w-full rounded-2xl border border-line bg-card px-3 text-base"
            autoComplete="off"
          />
        </label>
        <label className="block text-xs text-muted">
          {t.mapItem}
          <select
            value={itemId}
            onChange={(event) => setItemId(event.target.value)}
            className="mt-1 min-h-11 w-full rounded-2xl border border-line bg-card px-3 text-base"
          >
            {catalog.length === 0 ? <option value="">{t.choose}</option> : null}
            {catalog.map((item) => (
              <option key={item.itemId} value={item.itemId}>
                {lang === "en" ? item.nameEn || item.name : item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs text-muted">
          {t.mapUnits}
          <input
            value={units}
            onChange={(event) => setUnits(event.target.value)}
            inputMode="decimal"
            className="mt-1 min-h-11 w-full rounded-2xl border border-line bg-card px-3 text-base"
          />
        </label>
        <button
          type="button"
          onClick={save}
          disabled={pending || catalog.length === 0}
          className="c2-tap inline-flex min-h-11 items-center rounded-full bg-ink px-4 text-sm font-semibold text-white disabled:opacity-60"
        >
          {t.mapSave}
        </button>
      </div>

      {maps.length === 0 ? (
        <p className="text-sm text-ink/70">{t.mapEmpty}</p>
      ) : (
        <ul className="space-y-2">
          {maps.map((row) => (
            <li key={row.id} className="flex min-h-11 items-center justify-between gap-3 rounded-2xl bg-white px-3 py-2">
              <span className="min-w-0 text-sm">
                <span className="block font-semibold">{row.squareName}</span>
                <span className="block text-muted">
                  {row.itemName} · {row.unitsPerSale}
                </span>
              </span>
              <button
                type="button"
                onClick={() => remove(row.id)}
                disabled={pending}
                className="c2-tap shrink-0 text-sm font-semibold text-danger"
              >
                {t.mapDelete}
              </button>
            </li>
          ))}
        </ul>
      )}
      {message ? (
        <p role="status" className="text-sm">
          {message}
        </p>
      ) : null}
    </div>
  );
}
