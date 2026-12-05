"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { LANG_COOKIE, parseLang, type Lang } from "@/lib/i18n";

export async function setLanguage(lang: Lang) {
  (await cookies()).set(LANG_COOKIE, parseLang(lang), {
    path: "/",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
  });
  revalidatePath("/", "layout");
}
