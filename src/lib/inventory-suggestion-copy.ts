import { dict, stampLabel, type Lang } from "@/lib/i18n";
import { LOCATIONS, type LocationId } from "@/lib/location";
import {
  quotedLowDays,
  quotedOutDays,
  type Anomaly,
  type ItemPrediction,
  type StockStatus,
} from "@/lib/inventory-suggestions";

export type NamedPrediction = ItemPrediction & { name: string; nameEn: string };

export type NamedAnomaly = Anomaly & {
  name: string | null;
  nameEn: string | null;
  otherName: string | null;
  otherNameEn: string | null;
};

export type HomeSuggestionRow = {
  key: string;
  color: string;
  title: string;
  note: string;
  href: string;
};

export function productLabel(lang: Lang, item: { name: string; nameEn: string }): string {
  return lang === "en" ? item.nameEn || item.name : item.name;
}

export function confidenceLabel(lang: Lang, confidence: ItemPrediction["confidence"]): string {
  const labels = dict(lang).inventory.suggestions.confidence;
  return labels[confidence];
}

export function predictionHeadline(lang: Lang, name: string, prediction: ItemPrediction): string | null {
  const t = dict(lang).inventory.suggestions;
  if (prediction.daysUntilOut != null) return t.runout(name, prediction.daysUntilOut);
  if (prediction.daysUntilLow != null && !prediction.alreadyLow) return t.runningLow(name, prediction.daysUntilLow);
  return null;
}

export function explainPrediction(lang: Lang, prediction: ItemPrediction): string[] {
  const t = dict(lang).inventory.suggestions;
  const statusName = (status: StockStatus) => dict(lang).inventory.status[status];
  const lines: string[] = [];
  if (prediction.alreadyLow) lines.push(t.alreadyLow);
  if (prediction.cycles.sufficientToLow >= 2 && prediction.cycles.avgSufficientDays != null) {
    lines.push(t.whySufficient(prediction.cycles.sufficientToLow, prediction.cycles.avgSufficientDays));
  }
  if (prediction.cycles.lowToOut >= 2 && prediction.cycles.avgLowDays != null) {
    lines.push(t.whyLow(prediction.cycles.lowToOut, prediction.cycles.avgLowDays));
  }
  if (prediction.cycles.avgRestockDays != null && prediction.cycles.restocks >= 2) {
    lines.push(
      prediction.cycles.restockGaps >= 2
        ? t.whyRestock(prediction.cycles.restocks, prediction.cycles.avgRestockDays)
        : t.whyRestockOnce(prediction.cycles.avgRestockDays),
    );
  }
  if (
    prediction.cycles.daysInStatus != null &&
    prediction.cycles.daysInStatus > 0 &&
    (prediction.cycles.sufficientToLow >= 2 || prediction.cycles.lowToOut >= 2)
  ) {
    lines.push(t.whyInStatus(statusName(prediction.status), prediction.cycles.daysInStatus));
  }
  if (prediction.sales.applied) {
    if (prediction.sales.trend === "up") lines.push(t.whySalesUp);
    else if (prediction.sales.trend === "down") lines.push(t.whySalesDown);
    else lines.push(t.whySalesFlat);
  } else if (prediction.sales.observedDays > 0) {
    lines.push(t.whySalesThin);
  } else {
    lines.push(t.whyNoSales);
  }
  if (prediction.daysUntilOut == null && prediction.daysUntilLow != null) lines.push(t.untilOutUnknown);
  if (prediction.daysUntilLow == null && prediction.daysUntilOut != null && !prediction.alreadyLow) {
    lines.push(t.untilLowUnknown);
  }
  if (prediction.lastChanges.length > 0) {
    lines.push(t.lastChanges);
    for (const change of prediction.lastChanges) {
      const when = stampLabel(lang, new Date(change.at));
      lines.push(
        change.from
          ? t.lastChange(statusName(change.from), statusName(change.to), when)
          : t.lastMarked(statusName(change.to), when),
      );
    }
  }
  return lines;
}

export function anomalySentence(lang: Lang, row: NamedAnomaly, place: string): string {
  const t = dict(lang).inventory.suggestions;
  const name = lang === "en" ? row.nameEn || row.name || row.itemId || "" : row.name || row.nameEn || row.itemId || "";
  const other =
    lang === "en" ? row.otherNameEn || row.otherName || row.otherItemId || "" : row.otherName || row.otherNameEn || row.otherItemId || "";
  if (row.kind === "skip_low") return t.anomalySkip(name);
  if (row.kind === "flip_flop") return t.anomalyFlip(name);
  if (row.kind === "out_after_receipt") return t.anomalyOutAfter(name);
  if (row.kind === "location_stale") return t.anomalyLocation(place);
  if (row.kind === "stale_unreviewed") return t.anomalyStale(name);
  return t.anomalyBarcode(name, row.barcode ?? "", other);
}

export function homeSuggestionRows(
  locations: Array<{ locationId: LocationId; predictions: NamedPrediction[]; anomalies: NamedAnomaly[] }>,
  lang: Lang,
): HomeSuggestionRow[] {
  const rows: Array<HomeSuggestionRow & { sort: number }> = [];
  for (const location of locations) {
    const place = LOCATIONS[location.locationId].shortName;
    for (const prediction of location.predictions) {
      const outDays = quotedOutDays(prediction);
      const lowDays = quotedLowDays(prediction);
      const days = outDays ?? lowDays;
      if (days == null) continue;
      const name = productLabel(lang, prediction);
      const t = dict(lang).inventory.suggestions;
      const title = outDays != null ? t.runout(name, outDays) : t.runningLow(name, lowDays ?? days);
      const because = explainPrediction(lang, prediction)[0] ?? "";
      rows.push({
        key: `runout-${location.locationId}-${prediction.itemId}`,
        color: days <= 1 ? "#C4321F" : "#D99A00",
        title,
        note: `${place} · ${confidenceLabel(lang, prediction.confidence)}${because ? ` · ${because}` : ""}`,
        href: "/inventory",
        sort: days,
      });
    }
    for (const anomaly of location.anomalies) {
      if (anomaly.kind !== "location_stale" && anomaly.kind !== "barcode_mismatch" && anomaly.kind !== "skip_low" && anomaly.kind !== "out_after_receipt") {
        continue;
      }
      rows.push({
        key: `anomaly-${location.locationId}-${anomaly.kind}-${anomaly.itemId ?? "location"}-${anomaly.barcode ?? ""}`,
        color: anomaly.kind === "location_stale" || anomaly.kind === "barcode_mismatch" ? "#C4321F" : "#D99A00",
        title: anomalySentence(lang, anomaly, place),
        note: place,
        href: "/inventory",
        sort: anomaly.kind === "location_stale" ? -1 : 20,
      });
    }
  }
  return rows
    .sort((a, b) => a.sort - b.sort || a.title.localeCompare(b.title))
    .slice(0, 4)
    .map((row) => ({ key: row.key, color: row.color, title: row.title, note: row.note, href: row.href }));
}

