"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { normalizeSquareName, syncSquareOrderLines } from "@/lib/square-orders";

const ITEM_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/;

export async function saveSalesMapAction(input: {
  squareName: string;
  itemId: string;
  units: string;
}): Promise<{ ok: boolean }> {
  await requireSession();
  const squareName = normalizeSquareName(input.squareName ?? "");
  const itemId = (input.itemId ?? "").trim();
  const units = Number(input.units);
  if (!squareName || squareName.length > 200 || !ITEM_ID.test(itemId)) return { ok: false };
  if (!Number.isFinite(units) || units <= 0 || units > 1000) return { ok: false };
  const known = await prisma.teamInventoryItem.findFirst({ where: { itemId }, select: { itemId: true } });
  if (!known) return { ok: false };
  await prisma.inventorySalesMap.upsert({
    where: { squareName_itemId: { squareName, itemId } },
    create: { squareName, itemId, unitsPerSale: new Prisma.Decimal(units.toFixed(3)) },
    update: { unitsPerSale: new Prisma.Decimal(units.toFixed(3)) },
  });
  revalidatePath("/inventory");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function deleteSalesMapAction(id: string): Promise<void> {
  await requireSession();
  if (!id || id.length > 40) return;
  await prisma.inventorySalesMap.deleteMany({ where: { id } });
  revalidatePath("/inventory");
  revalidatePath("/dashboard");
}

export async function syncSquareOrdersAction(): Promise<{ ok: boolean; connected: boolean }> {
  await requireSession();
  try {
    const result = await syncSquareOrderLines();
    revalidatePath("/inventory");
    revalidatePath("/dashboard");
    return { ok: result.ok, connected: result.connected };
  } catch (error) {
    console.error("Square order sync failed", error instanceof Error ? error.message : "unknown");
    return { ok: false, connected: true };
  }
}
