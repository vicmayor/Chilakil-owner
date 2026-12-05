import { requireSession } from "@/lib/auth";
import { readReceipt } from "@/lib/accounting-store";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (session.role !== "owner") return new Response("Forbidden", { status: 403 });
  const { id } = await context.params;
  const receipt = await readReceipt(id);
  if (!receipt) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(receipt.data), {
    headers: {
      "content-type": receipt.mime,
      "content-disposition": `inline; filename="${receipt.name.replace(/"/g, "")}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
