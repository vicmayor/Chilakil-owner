import { SalesMapEditor } from "@/components/sales-map-editor";
import { StatPill } from "@/components/design/stat-pill";
import { LocationDot } from "@/components/ui";
import {
  anomalySentence,
  confidenceLabel,
  explainPrediction,
  predictionHeadline,
  productLabel,
} from "@/lib/inventory-suggestion-copy";
import { dict, placeTitle, type Lang } from "@/lib/i18n";
import type { SuggestionReport } from "@/lib/inventory-suggestion-load";
import { hasEstimate } from "@/lib/inventory-suggestions";
import type { LocationScope } from "@/lib/location";

export function InventorySuggestions({
  report,
  scope,
  lang,
}: {
  report: SuggestionReport;
  scope: LocationScope;
  lang: Lang;
}) {
  const t = dict(lang).inventory.suggestions;
  const history =
    report.historySource === "team-events"
      ? t.historyEvents
      : report.historySource === "snapshots"
        ? t.historySnapshots
        : t.historyNone;

  return (
    <section className="space-y-3" aria-label={t.heading}>
      <div className="px-1">
        <h2 className="font-display text-2xl font-extrabold leading-none">{t.heading}</h2>
        <p className="mt-2 text-sm leading-5 text-muted">{history}</p>
        {scope === "all" ? <p className="mt-1 text-sm leading-5 text-muted">{t.separate}</p> : null}
        <p className="mt-1 text-xs text-muted">{t.readOnly}</p>
      </div>

      <div className={report.locations.length > 1 ? "grid gap-4 md:grid-cols-2" : "space-y-4"}>
        {report.locations.map((location) => {
          const place = placeTitle(lang, location.locationId);
          const estimates = location.predictions.filter(hasEstimate);
          return (
            <div key={location.locationId} className="space-y-3" aria-label={place}>
              {scope === "all" ? (
                <div className="flex items-center justify-between gap-2 px-1">
                  <h3 className="text-lg font-extrabold">{place}</h3>
                  <LocationDot id={location.locationId} />
                </div>
              ) : null}
              {estimates.map((prediction) => {
                const name = productLabel(lang, prediction);
                const title = predictionHeadline(lang, name, prediction);
                if (!title) return null;
                return (
                  <article key={prediction.itemId} className="rounded-[22px] bg-card px-4 py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-[15px] font-semibold leading-5">{title}</h3>
                      <span className="shrink-0 text-xs text-muted">{confidenceLabel(lang, prediction.confidence)}</span>
                    </div>
                    <ul className="mt-2 space-y-1 text-sm leading-5 text-muted">
                      {explainPrediction(lang, prediction).map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </article>
                );
              })}
              {location.anomalies.length > 0 ? (
                <div className="space-y-2">
                  <p className="px-1 text-xs font-bold uppercase tracking-wide text-muted">{t.anomalies}</p>
                  {location.anomalies.map((anomaly) => (
                    <article
                      key={`${anomaly.kind}-${anomaly.itemId ?? "location"}-${anomaly.barcode ?? ""}`}
                      className="rounded-[22px] bg-warn-soft px-4 py-3 text-sm leading-5"
                    >
                      {anomalySentence(lang, anomaly, place)}
                    </article>
                  ))}
                </div>
              ) : null}
              {location.insufficient > 0 ? (
                <article className="rounded-[22px] bg-card px-4 py-3.5">
                  <p className="text-[15px] font-semibold">{t.insufficientCount(location.insufficient)}</p>
                  <p className="mt-1 text-sm leading-5 text-muted">{t.insufficientMore}</p>
                </article>
              ) : null}
            </div>
          );
        })}
      </div>

      <article className="rounded-[22px] bg-card px-4 py-3.5">
        <StatPill tone="pending">{t.comingSoon}</StatPill>
        <h3 className="mt-2 text-[15px] font-semibold">{t.reorderTitle}</h3>
        <p className="mt-1 text-sm leading-5 text-muted">{t.reorderBody}</p>
        <h3 className="mt-3 text-[15px] font-semibold">{t.spoilageTitle}</h3>
        <p className="mt-1 text-sm leading-5 text-muted">{t.spoilageBody}</p>
      </article>

      <article className="rounded-[22px] bg-card px-4 py-3.5">
        <h3 className="text-[15px] font-semibold">{t.salesTitle}</h3>
        <p className="mt-1 text-sm leading-5 text-muted">{t.salesBody}</p>
        <div className="mt-3">
          <SalesMapEditor
            lang={lang}
            squareConnected={report.squareConnected}
            catalog={report.catalog}
            maps={report.maps}
            unmapped={report.unmapped}
          />
        </div>
      </article>
    </section>
  );
}
