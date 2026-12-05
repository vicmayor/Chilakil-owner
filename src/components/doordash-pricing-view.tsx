import type { ReactNode } from "react";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getLocationScope } from "@/lib/scope";
import {
  isCombinedScope,
  locationIdsForScope,
  LOCATIONS,
  type LocationId,
} from "@/lib/location";
import { moneyExact, number } from "@/lib/format";
import { dict, placeTitle, type Lang } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { localizeStored } from "@/lib/stored-copy";
import { TopBar } from "@/components/top-bar";
import { Card, LocationDot } from "@/components/ui";

type LineStatus = "losing" | "ok" | "review" | "not_on_menu";

function statusLabel(lang: Lang, status: LineStatus): string {
  const t = dict(lang).pricing;
  if (status === "losing") return t.losing;
  if (status === "ok") return t.ok;
  if (status === "review") return t.review;
  return t.notOnMenu;
}

const STATUS_CLASS: Record<LineStatus, string> = {
  losing: "bg-red-600 text-white",
  ok: "bg-green-600 text-white",
  review: "bg-chile text-ink",
  not_on_menu: "bg-card text-ink ring-1 ring-ink/20",
};

function noteLabel(lang: Lang, kind: string): string {
  const t = dict(lang).pricing;
  if (kind === "check") return t.check;
  if (kind === "commission") return t.commission;
  if (kind === "exclusion") return t.excluded;
  return t.note;
}

function isStatus(value: string): value is LineStatus {
  return value === "losing" || value === "ok" || value === "review" || value === "not_on_menu";
}

function formatReportDate(lang: Lang, iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat(lang === "en" ? "en-US" : "es-MX", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day, 12)));
}

function dashMoney(value: number | null) {
  return value === null ? "—" : moneyExact(value);
}

function plusMoney(value: number | null) {
  return value === null ? "—" : `+${moneyExact(value)}`;
}

function deltaMoney(value: number | null) {
  if (value === null) return "—";
  if (value > 0) return `+${moneyExact(value)}`;
  return moneyExact(value);
}

function markupLabel(value: number | null) {
  return value === null ? "—" : `+${value}%`;
}

function StatusBadge({ status, lang }: { status: string; lang: Lang }) {
  const key = isStatus(status) ? status : "not_on_menu";
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-center text-[11px] font-bold leading-4 ${STATUS_CLASS[key]}`}
    >
      {statusLabel(lang, key)}
    </span>
  );
}

function Stat({
  label,
  value,
  tone = "default",
  emphasis = false,
}: {
  label: string;
  value: string;
  tone?: "default" | "bad" | "good";
  emphasis?: boolean;
}) {
  const valueColor =
    tone === "bad" ? "text-red-600" : tone === "good" ? "text-green-700" : "text-ink";
  return (
    <div className={`min-w-0 rounded-xl px-2.5 py-2 ${emphasis ? "bg-chile text-ink" : "bg-paper-2"}`}>
      <p className={`text-[11px] font-semibold leading-4 ${emphasis ? "text-ink/70" : "text-muted"}`}>
        {label}
      </p>
      <p
        className={`tabular mt-0.5 font-semibold leading-6 ${
          value.length > 10 ? "text-sm" : "text-lg"
        } ${emphasis ? "text-ink" : valueColor}`}
      >
        {value}
      </p>
    </div>
  );
}

export async function DoorDashPricingView({ tabs }: { tabs?: ReactNode }) {
  const scope = await getLocationScope();
  const lang = await getLang();
  const t = dict(lang).pricing;
  const ids = locationIdsForScope(scope);
  const reports = await prisma.doorDashPricingReport.findMany({
    where: { locationId: { in: ids } },
    include: {
      lines: { orderBy: { sortOrder: "asc" } },
      notes: { orderBy: { sortOrder: "asc" } },
    },
    orderBy: { reportDate: "desc" },
  });

  return (
    <>
      <TopBar
        title="DoorDash"
        subtitle={t.subtitle}
        scope={scope}
      />
      {tabs}
      <main className="space-y-4 overflow-x-hidden px-4 py-4">
        <div className="rounded-2xl bg-chile px-4 py-3 text-ink">
          <p className="text-base font-bold leading-5">
            {t.banner}
          </p>
          <p className="mt-1 text-sm leading-5">{t.bannerBody}</p>
        </div>

        {isCombinedScope(scope) ? (
          <div className="space-y-2">
            <p className="text-sm leading-5 text-muted">
              {t.separate}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {ids.map((id) => (
                <a
                  key={id}
                  href={`#pricing-${id}`}
                  className="flex min-h-11 items-center justify-center rounded-2xl border border-line bg-card px-3 text-sm font-bold"
                >
                  {t.reportLink(LOCATIONS[id].shortName)}
                </a>
              ))}
            </div>
          </div>
        ) : null}

        {ids.map((id) => {
          const locationReports = reports.filter((report) => report.locationId === id);
          return (
            <LocationReportList key={id} locationId={id} reports={locationReports} lang={lang} />
          );
        })}
      </main>
    </>
  );
}

type PricingReport = Prisma.DoorDashPricingReportGetPayload<{
  include: { lines: true; notes: true };
}>;

function LocationReportList({
  locationId,
  reports,
  lang,
}: {
  locationId: LocationId;
  reports: PricingReport[];
  lang: Lang;
}) {
  const place = LOCATIONS[locationId];

  if (reports.length === 0) {
    return (
      <Card>
        <LocationDot id={locationId} />
        <p className="mt-2 text-sm text-muted">{dict(lang).pricing.noReport(place.shortName)}</p>
      </Card>
    );
  }

  return (
    <div id={`pricing-${locationId}`} className="scroll-mt-28 space-y-4">
      {reports.map((report) => (
        <PricingReportSection key={report.id} locationId={locationId} report={report} lang={lang} />
      ))}
    </div>
  );
}

function PricingReportSection({
  locationId,
  report,
  lang,
}: {
  locationId: LocationId;
  report: PricingReport;
  lang: Lang;
}) {
  const place = LOCATIONS[locationId];
  const t = dict(lang).pricing;
  const say = (text: string | null) => localizeStored(lang, text);
  const items = report.lines.filter((line) => line.kind === "item");
  const addons = report.lines.filter((line) => line.kind === "addon");
  const losing = items.filter((line) => line.status === "losing").length;
  const review = items.filter((line) => line.status === "review").length;
  const ok = items.filter((line) => line.status === "ok").length;
  const popular = items
    .filter((line) => line.squareSold30d !== null)
    .slice()
    .sort((a, b) => (b.squareSold30d ?? 0) - (a.squareSold30d ?? 0));

  return (
    <section className="space-y-3" aria-labelledby={`pricing-${report.id}`}>
      <div className="rounded-2xl border border-line bg-card px-4 py-3 text-ink">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
          {place.shortName} · {locationId === "avondale" ? dict(lang).ui.trailer : dict(lang).ui.restaurant}
        </p>
        <h2 id={`pricing-${report.id}`} className="font-display mt-1 text-xl font-extrabold leading-6">
          {placeTitle(lang, locationId)}
        </h2>
        <p className="mt-1 text-sm leading-5 text-muted">
          {t.storeDate(report.doorDashStoreId, formatReportDate(lang, report.reportDate))}
        </p>
      </div>

      <Card>
        <p className="text-base font-semibold leading-6">
          {place.shortName}: {say(report.headline)}
        </p>
        <p className="mt-2 text-sm leading-5 text-muted">{say(report.summary)}</p>
        <ul className="mt-3 flex flex-wrap gap-2 text-[11px] font-bold">
          <li className="rounded-full bg-red-600 px-2.5 py-1 text-white">{t.losingCount(losing)}</li>
          <li className="rounded-full bg-green-600 px-2.5 py-1 text-white">{t.okCount(ok)}</li>
          <li className="rounded-full bg-chile px-2.5 py-1 text-ink">{t.reviewCount(review)}</li>
        </ul>
      </Card>

      <Card>
        <h3 className="text-sm font-semibold">{t.assumptions}</h3>
        <p className="mt-2 text-sm leading-5">{say(report.commissionNote)}</p>
        <p className="mt-2 text-sm leading-5 text-muted">{say(report.exclusionNote)}</p>
      </Card>

      <div className="space-y-3">
        <h3 className="px-1 text-sm font-semibold">{t.menuItems}</h3>
        {items.map((line) => (
          <PricingLineCard key={line.id} line={line} lang={lang} />
        ))}
        <p className="px-1 text-xs leading-5 text-muted">{say(report.methodNote)}</p>
      </div>

      <div className="space-y-3">
        <h3 className="px-1 text-sm font-semibold">{t.addons}</h3>
        {addons.map((line) => (
          <PricingLineCard key={line.id} line={line} lang={lang} />
        ))}
        {report.addonNote ? (
          <p
            className={`rounded-2xl px-4 py-3 text-sm leading-5 ${
              report.addonNoteTone === "review"
                ? "bg-chile font-medium text-ink"
                : "bg-paper-2 text-ink"
            }`}
          >
            {say(report.addonNote)}
          </p>
        ) : null}
      </div>

      <Card>
        <h3 className="text-sm font-semibold">{t.popularity}</h3>
        <ul className="mt-2 divide-y divide-line">
          {popular.map((line) => (
            <li key={line.id} className="flex items-baseline justify-between gap-3 py-2">
              <span className="text-sm leading-5">{line.name}</span>
              <span className="tabular text-lg font-semibold">{number(line.squareSold30d ?? 0)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm leading-5 text-muted">{say(report.popularityLead)}</p>
        <p className="mt-2 text-sm font-medium leading-5">{say(report.tenOrderExample)}</p>
      </Card>

      <Card>
        <h3 className="text-sm font-semibold">{t.notes}</h3>
        <ul className="mt-3 space-y-3">
          {report.notes.map((note) => (
            <li key={note.id} className="text-sm leading-5">
              <span
                className={`mb-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                  note.kind === "commission"
                    ? "bg-chile text-ink"
                    : note.kind === "check"
                      ? "bg-chile text-ink"
                      : note.kind === "exclusion"
                        ? "bg-ink text-white"
                        : "bg-paper-2 text-muted"
                }`}
              >
                {noteLabel(lang, note.kind)}
              </span>
              <p className="mt-1">{say(note.body)}</p>
            </li>
          ))}
        </ul>
      </Card>

      {report.pdfPath ? (
        <a
          href={report.pdfPath}
          download
          className="flex min-h-11 items-center justify-center rounded-full bg-chile px-4 text-sm font-bold text-ink"
        >
          {t.download(place.shortName)}
        </a>
      ) : null}
    </section>
  );
}

function PricingLineCard({ line, lang }: { line: PricingReport["lines"][number]; lang: Lang }) {
  const addon = line.kind === "addon";
  const price = addon ? plusMoney : dashMoney;
  const t = dict(lang).pricing;
  const vsTone = line.vsInStore !== null && line.vsInStore < 0 ? "bad" : line.vsInStore !== null && line.vsInStore >= 0 ? "good" : "default";

  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="text-base font-semibold leading-5 break-words">{line.name}</h4>
          {line.squareSold30d !== null ? (
            <p className="mt-1 text-xs text-muted">
              {t.sold(number(line.squareSold30d))}
            </p>
          ) : null}
        </div>
        <StatusBadge status={line.status} lang={lang} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Stat label={t.inStore} value={price(line.inStorePrice)} />
        <Stat label={t.ddNow} value={line.onDoorDash ? price(line.doorDashPrice) : t.notOnMenuValue} />
        <Stat label={t.markup} value={markupLabel(line.markupPct)} />
        <Stat label={t.keepNow} value={dashMoney(line.keepNow)} />
        <Stat label={t.vsInStore} value={deltaMoney(line.vsInStore)} tone={vsTone} />
        <Stat label={t.breakEven} value={price(line.breakEvenPrice)} />
        <Stat label={t.changeNeeded} value={deltaMoney(line.changeNeeded)} />
        <Stat label={t.youdKeep} value={dashMoney(line.keepRecommended)} />
      </div>
      <div className="mt-2">
        <Stat label={t.recommended} value={price(line.recommendedPrice)} emphasis />
      </div>
      {line.footnote ? (
        <p className="mt-3 rounded-xl bg-chile px-3 py-2 text-sm leading-5 font-medium text-ink">
          {localizeStored(lang, line.footnote)}
        </p>
      ) : null}
    </Card>
  );
}
