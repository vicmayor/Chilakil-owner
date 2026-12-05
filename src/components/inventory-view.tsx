import { AlertCard } from "@/components/design/alert-card";
import { InventoryCatalog, type InventoryChipSelection } from "@/components/inventory-catalog";
import { InventoryPermissionsCard } from "@/components/inventory-permissions-card";
import { SyncInventoryButton } from "@/components/sync-inventory-button";
import { TopBar } from "@/components/top-bar";
import { LocationDot } from "@/components/ui";
import { dict, placeTitle, stampLabel, type Lang } from "@/lib/i18n";
import type { LocationScope } from "@/lib/location";
import {
  recentInventoryAlerts,
  type InventoryLocationBlock,
  type InventoryPageData,
} from "@/lib/team-inventory";
import type { MappedInventorySummary } from "@/lib/team-inventory-mapper";
import type { InventoryPermissionsResult } from "@/lib/team-inventory-permissions";

export function InventoryScreen({
  data,
  scope,
  connected,
  chips,
  lang,
  permissions,
}: {
  data: InventoryPageData;
  scope: LocationScope;
  connected: boolean;
  chips: InventoryChipSelection;
  lang: Lang;
  permissions: InventoryPermissionsResult;
}) {
  const t = dict(lang).inventory;
  const singleBlock = scope === "all" ? null : data.blocks[0];
  const syncLabel = !connected
    ? t.notConnected
    : data.lastSuccessAt
      ? t.lastSynced(stampLabel(lang, new Date(data.lastSuccessAt)), data.stale)
      : t.notSynced;

  return (
    <>
      <TopBar
        title={t.title}
        subtitle={t.subtitle}
        scope={scope}
        syncLabel={syncLabel}
        syncAction={connected ? <SyncInventoryButton lang={lang} /> : undefined}
      />
      <main className="space-y-4 px-4 py-4 md:px-6">
        {connected ? null : (
          <AlertCard tone="notice" title={t.notConnected}>
            {t.notConnectedBody}
          </AlertCard>
        )}
        {data.stale && data.lastError ? (
          <AlertCard tone="problem" title={t.stale}>
            {data.lastError}
          </AlertCard>
        ) : null}
        <InventoryPermissionsCard result={permissions} scope={scope} lang={lang} />
        {singleBlock?.hasSummary ? <InventoryActionAlert summary={singleBlock.summary} lang={lang} /> : null}
        <RecentAlerts blocks={data.blocks} lang={lang} />
        {data.blocks.map((block) => (
          <LocationInventory
            key={block.locationId}
            block={block}
            chips={chips}
            showAlert={scope === "all"}
            labeled={scope === "all"}
            lang={lang}
          />
        ))}
      </main>
    </>
  );
}

function RecentAlerts({ blocks, lang }: { blocks: InventoryLocationBlock[]; lang: Lang }) {
  const alerts = recentInventoryAlerts(blocks, lang);
  if (alerts.length === 0) return null;
  return (
    <AlertCard tone="notice" title={dict(lang).inventory.recent}>
      <ul className="space-y-2">
        {alerts.map((alert) => (
          <li key={alert.key}>{alert.line}</li>
        ))}
      </ul>
    </AlertCard>
  );
}

function InventoryActionAlert({ summary, lang }: { summary: MappedInventorySummary; lang: Lang }) {
  const t = dict(lang).inventory;
  return (
    <AlertCard tone="problem" title={t.action(summary.toBuy, summary.onTheWay)}>
      {t.outDetail(summary.out)}
    </AlertCard>
  );
}

function LocationInventory({
  block,
  chips,
  showAlert,
  labeled,
  lang,
}: {
  block: InventoryLocationBlock;
  chips: InventoryChipSelection;
  showAlert: boolean;
  labeled: boolean;
  lang: Lang;
}) {
  const t = dict(lang).inventory;
  const place = placeTitle(lang, block.locationId);

  return (
    <section className="space-y-3" aria-label={place}>
      {labeled ? (
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 className="font-display text-2xl font-extrabold leading-none">{place}</h2>
          <LocationDot id={block.locationId} />
        </div>
      ) : null}
      {showAlert && block.hasSummary ? <InventoryActionAlert summary={block.summary} lang={lang} /> : null}
      {block.generatedAt ? (
        <p className="text-xs text-muted">{t.reportTime(stampLabel(lang, new Date(block.generatedAt)))}</p>
      ) : null}
      {block.hasSummary ? (
        <InventoryCatalog block={block} chips={chips} lang={lang} />
      ) : (
        <AlertCard tone="notice" title={t.noReport}>
          {t.noReportBody}
        </AlertCard>
      )}
    </section>
  );
}
