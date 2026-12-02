"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";

export async function togglePresentation() {
  await requireSession();
  const jar = await cookies();
  if (jar.get("chilakil-presentation")?.value === "1") {
    jar.delete("chilakil-presentation");
  } else {
    jar.set("chilakil-presentation", "1", {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/",
    });
  }
  redirect("/concepto-2");
}
