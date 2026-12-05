"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import { isLocationId } from "@/lib/location";
import { addBankRule, confirmBankTransaction, importCheckingCsv, saveColumnMap, saveStatementBalance, syncSquarePayouts } from "@/lib/bank-store";

async function ownerId(): Promise<string | null> {
  const session = await requireSession();
  return session.role === "owner" ? session.id : null;
}

function refresh() {
  revalidatePath("/accounting/bank");
  revalidatePath("/accounting");
}

export async function syncPayoutsAction(): Promise<{ ok: boolean; error?: string; upserted?: number }> {
  const userId = await ownerId();
  if (!userId) return { ok: false, error: "owner" };
  try {
    const result = await syncSquarePayouts(userId);
    refresh();
    if (!result.connected) return { ok: false, error: "missing" };
    return { ok: true, upserted: result.upserted };
  } catch {
    return { ok: false, error: "square" };
  }
}

export async function saveColumnsAction(formData: FormData): Promise<void> {
  const userId = await ownerId();
  if (!userId) return;
  await saveColumnMap({
    date: String(formData.get("date") ?? "Date").trim() || "Date",
    description: String(formData.get("description") ?? "Description").trim() || "Description",
    amount: String(formData.get("amount") ?? "").trim(),
    debit: String(formData.get("debit") ?? "").trim(),
    credit: String(formData.get("credit") ?? "").trim(),
  });
  refresh();
}

export async function importCsvAction(formData: FormData): Promise<{ ok: boolean; error?: string; added?: number; skipped?: number }> {
  const userId = await ownerId();
  if (!userId) return { ok: false, error: "owner" };
  const locationId = String(formData.get("locationId") ?? "");
  if (!isLocationId(locationId)) return { ok: false, error: "location" };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0 || file.size > 2_000_000) return { ok: false, error: "file" };
  const text = await file.text();
  const result = await importCheckingCsv({
    userId,
    locationId,
    month: String(formData.get("month") ?? ""),
    filename: file.name,
    text,
  });
  if (!result.ok) return result;
  refresh();
  return result;
}

export async function confirmTxnAction(formData: FormData): Promise<void> {
  const userId = await ownerId();
  if (!userId) return;
  const locationId = String(formData.get("locationId") ?? "");
  if (!isLocationId(locationId)) return;
  await confirmBankTransaction({
    userId,
    id: String(formData.get("id") ?? ""),
    accountCode: String(formData.get("accountCode") ?? ""),
    locationId,
  });
  refresh();
}

export async function addRuleAction(formData: FormData): Promise<void> {
  const userId = await ownerId();
  if (!userId) return;
  await addBankRule({
    userId,
    keyword: String(formData.get("keyword") ?? ""),
    accountCode: String(formData.get("accountCode") ?? ""),
    locationId: String(formData.get("locationId") ?? ""),
  });
  refresh();
}

export async function saveBalanceAction(formData: FormData): Promise<void> {
  const userId = await ownerId();
  if (!userId) return;
  const locationId = String(formData.get("locationId") ?? "");
  if (!isLocationId(locationId)) return;
  const endingRaw = String(formData.get("ending") ?? "").trim();
  await saveStatementBalance({
    userId,
    locationId,
    month: String(formData.get("month") ?? ""),
    starting: Number(formData.get("starting")),
    ending: endingRaw === "" ? null : Number(endingRaw),
  });
  refresh();
}
