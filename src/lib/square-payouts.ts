import type { LocationId } from "@/lib/location";
import { fromCents } from "@/lib/accounting";
import { phoenixToday } from "@/lib/dates";

/**
 * Read-only Square Payouts API. Deposits into Square Checking show up here
 * when the destination is a bank account. The checking register itself
 * (card spend, ACH, bill pay) is not in this API.
 * Scope required on the existing access token: PAYOUTS_READ.
 * Env already used by Owner: SQUARE_GLENDALE_ACCESS_TOKEN, SQUARE_GLENDALE_LOCATION_ID,
 * SQUARE_AVONDALE_ACCESS_TOKEN, SQUARE_AVONDALE_LOCATION_ID.
 */

export const SQUARE_VERSION = "2026-01-22";
export const SQUARE_CONNECT = "https://connect.squareup.com";

export type SquareEnv = {
  SQUARE_GLENDALE_ACCESS_TOKEN?: string;
  SQUARE_GLENDALE_LOCATION_ID?: string;
  SQUARE_AVONDALE_ACCESS_TOKEN?: string;
  SQUARE_AVONDALE_LOCATION_ID?: string;
  [key: string]: string | undefined;
};

export type SquarePayoutFact = {
  squarePayoutId: string;
  locationId: LocationId;
  status: string;
  arrivalDate: string;
  amount: number;
  destinationType: string;
  payoutType: string;
  endToEndId: string;
};

type Money = { amount?: number; currency?: string };
type PayoutDto = {
  id?: string;
  status?: string;
  location_id?: string;
  amount_money?: Money;
  destination?: { type?: string };
  type?: string;
  arrival_date?: string;
  end_to_end_id?: string;
  created_at?: string;
};

export function squareLocationConfig(env: SquareEnv = process.env): { locationId: LocationId; token: string; squareLocationId: string }[] {
  const rows: { locationId: LocationId; token: string; squareLocationId: string }[] = [];
  const glendaleToken = env.SQUARE_GLENDALE_ACCESS_TOKEN?.trim();
  const glendaleId = env.SQUARE_GLENDALE_LOCATION_ID?.trim();
  if (glendaleToken && glendaleId) rows.push({ locationId: "glendale", token: glendaleToken, squareLocationId: glendaleId });
  const avondaleToken = env.SQUARE_AVONDALE_ACCESS_TOKEN?.trim();
  const avondaleId = env.SQUARE_AVONDALE_LOCATION_ID?.trim();
  if (avondaleToken && avondaleId) rows.push({ locationId: "avondale", token: avondaleToken, squareLocationId: avondaleId });
  return rows;
}

export function missingSquarePayoutEnv(env: SquareEnv = process.env): string[] {
  const missing: string[] = [];
  if (!env.SQUARE_GLENDALE_ACCESS_TOKEN?.trim()) missing.push("SQUARE_GLENDALE_ACCESS_TOKEN");
  if (!env.SQUARE_GLENDALE_LOCATION_ID?.trim()) missing.push("SQUARE_GLENDALE_LOCATION_ID");
  if (!env.SQUARE_AVONDALE_ACCESS_TOKEN?.trim()) missing.push("SQUARE_AVONDALE_ACCESS_TOKEN");
  if (!env.SQUARE_AVONDALE_LOCATION_ID?.trim()) missing.push("SQUARE_AVONDALE_LOCATION_ID");
  return missing;
}

export function mapPayout(dto: PayoutDto, locationId: LocationId): SquarePayoutFact | null {
  if (!dto.id || !dto.status) return null;
  const currency = dto.amount_money?.currency;
  if (currency && currency !== "USD") return null;
  const amount = fromCents(dto.amount_money?.amount ?? 0);
  const arrivalDate = /^\d{4}-\d{2}-\d{2}$/.test(dto.arrival_date ?? "")
    ? dto.arrival_date!
    : (dto.created_at ?? "").slice(0, 10) || phoenixToday();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(arrivalDate)) return null;
  return {
    squarePayoutId: dto.id,
    locationId,
    status: dto.status,
    arrivalDate,
    amount,
    destinationType: dto.destination?.type ?? "",
    payoutType: dto.type ?? "",
    endToEndId: dto.end_to_end_id ?? "",
  };
}

export async function listSquarePayouts(
  token: string,
  squareLocationId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<PayoutDto[]> {
  const payouts: PayoutDto[] = [];
  let cursor = "";
  for (let page = 0; page < 20; page += 1) {
    const url = new URL(`${SQUARE_CONNECT}/v2/payouts`);
    url.searchParams.set("location_id", squareLocationId);
    url.searchParams.set("sort_order", "DESC");
    if (cursor) url.searchParams.set("cursor", cursor);
    const response = await fetchImpl(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        "Square-Version": SQUARE_VERSION,
      },
    });
    if (!response.ok) throw new Error(`Square payouts returned ${response.status}`);
    const body = (await response.json()) as { payouts?: PayoutDto[]; cursor?: string };
    payouts.push(...(body.payouts ?? []));
    if (!body.cursor) break;
    cursor = body.cursor;
  }
  return payouts;
}
