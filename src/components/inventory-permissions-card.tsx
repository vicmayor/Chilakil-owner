import { Check, Lock } from "lucide-react";
import { delay, EmptyCard, Footnote, SectionTitle, WhiteCard } from "@/components/design/c2";
import { dict, type Lang } from "@/lib/i18n";
import type { LocationScope } from "@/lib/location";
import {
  filterInventoryPermissions,
  type InventoryPermissionQueryLocation,
  type InventoryPermissionsResult,
} from "@/lib/team-inventory-permissions";

/** Read-only. Who may send inventory is changed in Chilakil Team, not here. */
export function InventoryPermissionsCard({
  result,
  scope,
  lang,
}: {
  result: InventoryPermissionsResult;
  scope: LocationScope;
  lang: Lang;
}) {
  const t = dict(lang).inventoryPermissions;
  const people = result.status === "ready" ? filterInventoryPermissions(result.employees, scope) : [];

  return (
    <section aria-label={t.title} className="flex flex-col gap-2">
      <SectionTitle>{t.title}</SectionTitle>
      {result.status === "unavailable" ? (
        <EmptyCard title={t.unavailable} />
      ) : people.length === 0 ? (
        <EmptyCard title={scope === "all" ? t.nobodyAll : t.nobody} />
      ) : (
        <WhiteCard className="px-4">
          <ul>
            {people.map((person, index) => (
              <li
                key={person.id}
                className="c2-rise flex items-center gap-3 border-b border-[#f0f0f0] py-3 last:border-b-0"
                style={delay(120 + index * 50)}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium">{person.name}</span>
                  <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {person.allowedLocations.map((location) => (
                      <LocationChip key={location} location={location} />
                    ))}
                    {person.configured ? null : (
                      <span className="inline-flex items-center rounded-full bg-paper px-2 py-0.5 text-[11px] font-semibold text-muted">
                        {t.defaultTag}
                      </span>
                    )}
                  </span>
                </span>
                <span
                  role="img"
                  aria-label={person.canSendInventory ? t.canSend : t.cannotSend}
                  className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${
                    person.canSendInventory ? "bg-sage-soft text-sage" : "bg-paper text-muted"
                  }`}
                >
                  {person.canSendInventory ? (
                    <Check size={18} strokeWidth={2.6} aria-hidden />
                  ) : (
                    <Lock size={16} strokeWidth={2.4} aria-hidden />
                  )}
                </span>
              </li>
            ))}
          </ul>
        </WhiteCard>
      )}
      {result.stale ? <Footnote>{t.stale}</Footnote> : null}
      <Footnote>{t.footer}</Footnote>
    </section>
  );
}

function LocationChip({ location }: { location: InventoryPermissionQueryLocation }) {
  const avondale = location === "Avondale";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
        avondale ? "bg-avondale text-ink ring-1 ring-ink" : "bg-glendale text-white"
      }`}
    >
      {location}
    </span>
  );
}
