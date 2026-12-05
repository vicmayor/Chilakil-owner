"use client";

import { useState, useSyncExternalStore } from "react";
import { dict, LANG_COOKIE, parseLang, type Lang } from "@/lib/i18n";

function readLang() {
  const match = document.cookie.match(new RegExp(`(?:^|; )${LANG_COOKIE}=([^;]*)`));
  return parseLang(match ? decodeURIComponent(match[1]) : undefined);
}

const noop = () => () => {};

/** Marketing could not load. Saved data is untouched; retry reloads the page. */
export default function MarketingError() {
  const [pending, setPending] = useState(false);
  const lang = useSyncExternalStore<Lang>(noop, readLang, () => "es");
  const t = dict(lang).marketing;
  return (
    <main className="flex flex-col gap-3 px-5 pt-[calc(env(safe-area-inset-top)+28px)] md:px-8">
      <div role="alert" className="rounded-[22px] bg-card px-5 py-7 text-center">
        <p className="text-base font-semibold">{t.errorTitle}</p>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{t.errorBody}</p>
        <button
          type="button"
          onClick={() => {
            setPending(true);
            window.location.reload();
          }}
          disabled={pending}
          className="c2-tap mx-auto mt-4 inline-flex items-center justify-center rounded-full bg-ink px-6 text-sm font-semibold text-chile disabled:opacity-60"
        >
          {t.retry}
        </button>
      </div>
    </main>
  );
}
