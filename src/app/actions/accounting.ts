"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import { addAccount, addManualEntry, addPayrollWorker, recordCashWage, renameAccount, setPayMethod, setTaxLine, setTaxPreset } from "@/lib/accounting-store";
import { isAccountKind, isPaidFrom } from "@/lib/accounting";
import { parseTaxPreset } from "@/lib/tax-pack";
import { isLocationId } from "@/lib/location";

async function ownerId(): Promise<string | null> {
  const session = await requireSession();
  return session.role === "owner" ? session.id : null;
}

export async function recordExpense(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const userId = await ownerId();
  if (!userId) return { ok: false, error: "owner" };
  const locationId = String(formData.get("locationId") ?? "");
  if (!isLocationId(locationId)) return { ok: false, error: "location" };
  const file = formData.get("receipt");
  let receipt: { name: string; mime: string; data: Buffer } | null = null;
  if (file instanceof File && file.size > 0) {
    receipt = { name: file.name, mime: file.type || "application/octet-stream", data: Buffer.from(await file.arrayBuffer()) };
  }
  const paidFrom = String(formData.get("paidFrom") ?? "");
  if (!isPaidFrom(paidFrom)) return { ok: false, error: "paidFrom" };
  const result = await addManualEntry({
    userId,
    locationId,
    accountCode: String(formData.get("accountCode") ?? ""),
    date: String(formData.get("date") ?? ""),
    amount: Number(formData.get("amount")),
    vendor: String(formData.get("vendor") ?? ""),
    note: String(formData.get("note") ?? ""),
    paidFrom,
    receipt,
  });
  if (!result.ok) return { ok: false, error: result.error };
  revalidatePath("/accounting");
  revalidatePath("/accounting/taxes");
  return { ok: true };
}

export async function renameAccountAction(formData: FormData): Promise<void> {
  const userId = await ownerId();
  if (!userId) return;
  const lang = formData.get("lang") === "en" ? "en" : "es";
  await renameAccount(String(formData.get("code") ?? ""), lang, String(formData.get("name") ?? ""));
  revalidatePath("/accounting");
}

export async function setPayMethodAction(formData: FormData): Promise<void> {
  const userId = await ownerId();
  if (!userId) return;
  await setPayMethod(String(formData.get("workerId") ?? ""), String(formData.get("payMethod") ?? ""));
  revalidatePath("/accounting/payroll");
}

export async function addPayrollWorkerAction(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const userId = await ownerId();
  if (!userId) return { ok: false, error: "owner" };
  const saved = await addPayrollWorker(String(formData.get("name") ?? ""));
  if (!saved) return { ok: false, error: "name" };
  revalidatePath("/accounting/payroll");
  return { ok: true };
}

export async function recordCashWageAction(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const userId = await ownerId();
  if (!userId) return { ok: false, error: "owner" };
  const locationId = String(formData.get("locationId") ?? "");
  if (!isLocationId(locationId)) return { ok: false, error: "location" };
  const paidFrom = String(formData.get("paidFrom") ?? "");
  if (!isPaidFrom(paidFrom)) return { ok: false, error: "paidFrom" };
  const file = formData.get("receipt");
  let receipt: { name: string; mime: string; data: Buffer } | null = null;
  if (file instanceof File && file.size > 0) {
    receipt = { name: file.name, mime: file.type || "application/octet-stream", data: Buffer.from(await file.arrayBuffer()) };
  }
  const result = await recordCashWage({
    userId,
    workerId: String(formData.get("workerId") ?? ""),
    locationId,
    date: String(formData.get("date") ?? ""),
    periodDate: String(formData.get("periodDate") ?? ""),
    amount: Number(String(formData.get("amount") ?? "").replace(/[$,]/g, "")),
    note: String(formData.get("note") ?? ""),
    paidFrom,
    receipt,
  });
  if (!result.ok) return result;
  revalidatePath("/accounting/payroll");
  revalidatePath("/accounting");
  revalidatePath("/accounting/taxes");
  revalidatePath("/employees");
  return { ok: true };
}

export async function setTaxPresetAction(formData: FormData): Promise<void> {
  const userId = await ownerId();
  if (!userId) return;
  await setTaxPreset(parseTaxPreset(String(formData.get("preset") ?? "")));
  revalidatePath("/accounting/taxes");
}

export async function setTaxLineAction(formData: FormData): Promise<void> {
  const userId = await ownerId();
  if (!userId) return;
  await setTaxLine(String(formData.get("code") ?? ""), String(formData.get("taxLine") ?? ""));
  revalidatePath("/accounting/taxes");
}

export async function addAccountAction(formData: FormData): Promise<void> {
  const userId = await ownerId();
  if (!userId) return;
  const kind = String(formData.get("kind") ?? "");
  if (!isAccountKind(kind)) return;
  await addAccount({
    code: String(formData.get("code") ?? ""),
    nameEs: String(formData.get("nameEs") ?? ""),
    nameEn: String(formData.get("nameEn") ?? ""),
    kind,
  });
  revalidatePath("/accounting");
}
