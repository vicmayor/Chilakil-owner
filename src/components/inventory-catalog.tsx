"use client";

import { useMemo, useState } from "react";
import { Accordion } from "@/components/design/accordion";
import { AlertCard } from "@/components/design/alert-card";
import { RecordCard } from "@/components/design/record-card";
import { FilterSelect, SearchField } from "@/components/design/search-field";
import { SectionTabs } from "@/components/design/section-tabs";
import { StatPill } from "@/components/design/stat-pill";
import { formatPhoenixDateTime } from "@/lib/dates";
import { dict, inventoryGroupName, type Lang } from "@/lib/i18n";
import type { LocationId } from "@/lib/location";
import {
  INVENTORY_CHIPS,
  categoryLabel,
  filterInventoryItems,
  groupInventoryByCategory,
  quantityLabel,
  type InventoryChip,
  type InventoryItemView,
  type InventoryLocationBlock,
} from "@/lib/team-inventory";

export type InventoryChipSelection = Record<LocationId, InventoryChip | null>;

export function InventoryCatalog({
  block,
  chips,
  lang,
}: {
  block: InventoryLocationBlock;
  chips: InventoryChipSelection;
  lang: Lang;
}) {
  const t = dict(lang).inventory;
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const chip = chips[block.locationId];
  const categories = useMemo(() => {
    const labels = [...new Set(block.items.map((item) => categoryLabel(item.category)))];
    const known = new Map(groupInventoryByCategory(block.items).map((group, index) => [group.label, index]));
    return labels.sort((a, b) => (known.get(a) ?? 0) - (known.get(b) ?? 0));
  }, [block.items]);
  const visible = filterInventoryItems(block.items, {
    chip,
    category: category || null,
    search,
  });

  return (
    <div className="space-y-3">
      <SectionTabs
        ariaLabel={t.filters(block.locationId)}
        tabs={[
          {
            id: `${block.locationId}-all`,
            href: chipHref(block.locationId, null, chips),
            label: t.all,
            active: chip == null,
          },
          ...INVENTORY_CHIPS.map((option) => ({
            id: `${block.locationId}-${option.id}`,
            href: chipHref(block.locationId, option.id, chips),
            label: `${t.chips[option.id]} ${block.summary[option.id]}`,
            active: chip === option.id,
          })),
        ]}
      />
      <div className="flex flex-col gap-2">
        <label className="sr-only" htmlFor={`search-${block.locationId}`}>
          {t.search}
        </label>
        <SearchField
          id={`search-${block.locationId}`}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t.search}
        />
        <label className="text-xs font-semibold text-muted" htmlFor={`category-${block.locationId}`}>
          {t.category}
        </label>
        <FilterSelect
          id={`category-${block.locationId}`}
          value={category}
          onChange={(event) => setCategory(event.target.value)}
        >
          <option value="">{t.allCategories}</option>
          {categories.map((name) => (
            <option key={name} value={name}>
              {inventoryGroupName(lang, name)}
            </option>
          ))}
        </FilterSelect>
        <p className="text-xs text-muted">{t.pendingNote}</p>
      </div>
      {visible.length === 0 ? (
        <AlertCard tone="notice" title={t.noMatch} />
      ) : (
        <div className="space-y-2">
          {groupInventoryByCategory(visible).map((group) => (
            <Accordion
              key={group.label}
              title={inventoryGroupName(lang, group.label)}
              lang={lang}
              count={group.items.length}
              pending={group.pending}
              defaultOpen={group.pending > 0}
            >
              <ul className="space-y-3">
                {group.items.map((item) => (
                  <li key={item.itemId}>
                    <ItemCard item={item} lang={lang} />
                  </li>
                ))}
              </ul>
            </Accordion>
          ))}
        </div>
      )}
    </div>
  );
}

function chipHref(locationId: LocationId, chip: InventoryChip | null, chips: InventoryChipSelection): string {
  const next: InventoryChipSelection = { ...chips, [locationId]: chip };
  const params = new URLSearchParams();
  for (const id of ["glendale", "avondale"] as const) {
    const value = next[id];
    if (value) params.set(id, value);
  }
  const query = params.toString();
  return query ? `/inventory?${query}` : "/inventory";
}

function ItemCard({ item, lang }: { item: InventoryItemView; lang: Lang }) {
  const t = dict(lang).inventory;
  const purchase =
    item.purchase && item.purchase in t.purchaseStatus
      ? t.purchaseStatus[item.purchase as keyof typeof t.purchaseStatus]
      : "—";
  const delivery =
    item.deliveryStatus && item.deliveryStatus in t.deliveryStatus
      ? t.deliveryStatus[item.deliveryStatus as keyof typeof t.deliveryStatus]
      : "—";
  const neededBy =
    item.neededBy && item.neededBy in t.neededBy ? t.neededBy[item.neededBy as keyof typeof t.neededBy] : null;
  const due = item.neededDate ? (item.neededOverdue ? `${item.neededDate} ${t.overdue}` : item.neededDate) : null;
  return (
    <RecordCard
      title={item.name}
      kicker={`${item.nameEn} · ${inventoryGroupName(lang, categoryLabel(item.category))}`}
      status={t.status[item.status]}
      statusTone={statusTone(item.status)}
      fields={[
        { label: t.purchase, value: purchase },
        { label: t.delivery, value: delivery },
      ]}
    >
      <p className="font-display text-3xl font-black leading-none tabular">{quantityLabel(item.quantityOnHand, item.unit, lang)}</p>
      {item.unitLabel ? <p className="mt-1 text-xs text-muted">{item.unitLabel}</p> : null}
      {item.supplier ? <p className="mt-1 text-xs text-muted">{item.supplier}</p> : null}
      {item.neededLabel ? (
        <p className={`mt-3 flex flex-wrap items-center gap-2 text-sm font-bold ${item.neededOverdue ? "text-danger" : "text-ink"}`}>
          <span>
            {neededBy ? `${neededBy} · ` : ""}
            {due}
          </span>
          {item.neededOverdue ? <StatPill tone="pending">{t.overdue}</StatPill> : null}
        </p>
      ) : null}
      <p className="mt-3 text-xs text-muted">{t.lastCount(countLabel(item.lastCountedAt, item.lastCountedBy, lang))}</p>
      {item.lastUpdatedAt ? (
        <p className="text-xs text-muted">{t.updated(countLabel(item.lastUpdatedAt, item.lastUpdatedBy, lang))}</p>
      ) : null}
    </RecordCard>
  );
}

function statusTone(status: InventoryItemView["status"]): "muted" | "pending" | "ok" {
  if (status === "sufficient") return "ok";
  if (status === "unreviewed") return "muted";
  return "pending";
}

function countLabel(at: string | null, by: string | null, lang: Lang): string {
  if (!at) return dict(lang).inventory.notCounted;
  const when = formatPhoenixDateTime(new Date(at));
  return by ? `${when} · ${by}` : when;
}
