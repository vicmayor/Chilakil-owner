import { NextRequest } from "next/server";
import { requireSession } from "@/lib/auth";
import { getLocationScope } from "@/lib/scope";
import { phoenixToday } from "@/lib/dates";
import { zipBuffers } from "@/lib/accounting-export";
import { receiptsForYear } from "@/lib/accounting-store";

export async function GET(request: NextRequest) {
  const session = await requireSession();
  if (session.role !== "owner") return new Response("Forbidden", { status: 403 });
  const raw = request.nextUrl.searchParams.get("year") ?? "";
  const year = /^\d{4}$/.test(raw) ? Number(raw) : Number(phoenixToday().slice(0, 4));
  const scope = await getLocationScope();
  const rows = await receiptsForYear(scope, year);
  const used = new Map<string, number>();
  const files = rows.flatMap((row) => {
    if (!row.receiptData) return [];
    const base = `${row.date}-${row.locationId}-${(row.vendor || row.receiptName || "receipt").replace(/[^\w.-]+/g, "_")}`.slice(0, 80);
    const count = used.get(base) ?? 0;
    used.set(base, count + 1);
    const ext = row.receiptMime === "application/pdf" ? "pdf" : row.receiptMime === "image/png" ? "png" : row.receiptMime === "image/webp" ? "webp" : "jpg";
    return [{ name: `${base}${count ? `-${count}` : ""}.${ext}`, data: Buffer.from(row.receiptData) }];
  });
  const zip = files.length > 0 ? zipBuffers(files) : zipBuffers([{ name: "empty.txt", data: Buffer.from("No receipts\n") }]);
  return new Response(new Uint8Array(zip), {
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="recibos-${year}.zip"`,
      "cache-control": "private, no-store",
    },
  });
}
