"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ScanFace } from "lucide-react";
import { startRegistration } from "@simplewebauthn/browser";
import { dict, type Dict, type Lang } from "@/lib/i18n";

export function FaceIdOffer({
  enabled,
  persist = false,
  lang = "es",
}: {
  enabled: boolean;
  persist?: boolean;
  lang?: Lang;
}) {
  const router = useRouter();
  const [on, setOn] = useState(enabled);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const t = dict(lang).faceId;

  async function enable() {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      if (!window.PublicKeyCredential) {
        throw new Error(t.unsupported);
      }
      const optionsResponse = await fetch("/api/passkey/register/options", { method: "POST" });
      const optionsJSON = await optionsResponse.json();
      if (!optionsResponse.ok) {
        throw new Error(optionsJSON.error ?? t.notStarted);
      }
      const attestation = await startRegistration({ optionsJSON });
      const verifyResponse = await fetch("/api/passkey/register/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(attestation),
      });
      const verified = await verifyResponse.json();
      if (!verifyResponse.ok) {
        throw new Error(verified.error ?? t.notSaved);
      }
      setOn(true);
      router.refresh();
    } catch (caught) {
      setError(message(caught, t));
    } finally {
      setPending(false);
    }
  }

  if (on && !persist) return null;

  if (on) {
    return (
      <section className="flex items-center gap-3 rounded-[22px] bg-card px-4 py-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-chile text-ink">
          <ScanFace size={22} aria-hidden />
        </span>
        <div>
          <p className="font-semibold leading-tight">{t.on}</p>
          <p className="text-[13px] text-muted">{t.onBody}</p>
        </div>
      </section>
    );
  }

  return (
    <section className="c2-rise rounded-[22px] bg-card px-4 py-4">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-chile text-ink">
          <ScanFace size={22} aria-hidden />
        </span>
        <div>
          <p className="text-[15px] font-semibold leading-tight">{t.enable}</p>
          <p className="mt-1 text-[13px] leading-5 text-muted">{t.body}</p>
        </div>
      </div>
      {error ? <p className="mt-3 rounded-2xl bg-danger-soft px-3 py-2 text-sm font-medium text-danger">{error}</p> : null}
      <button
        type="button"
        onClick={enable}
        disabled={pending}
        className="c2-tap mt-3 flex w-full items-center justify-center rounded-full bg-ink px-4 text-[15px] font-semibold text-chile disabled:opacity-60"
      >
        {pending ? t.waiting : t.enable}
      </button>
    </section>
  );
}

function message(error: unknown, t: Dict["faceId"]): string {
  const name = error && typeof error === "object" && "name" in error ? String(error.name) : "";
  if (name === "NotAllowedError") return t.cancelled;
  if (name === "InvalidStateError") return t.already;
  if (error instanceof Error && error.message) return error.message;
  return t.failed;
}
