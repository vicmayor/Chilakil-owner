"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ScanFace } from "lucide-react";
import { startAuthentication } from "@simplewebauthn/browser";
import { dict, type Lang } from "@/lib/i18n";

export function FaceIdSignIn({ lang }: { lang: Lang }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const t = dict(lang).login;

  async function signIn() {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      if (!window.PublicKeyCredential) {
        throw new Error(t.faceBrowser);
      }
      const optionsResponse = await fetch("/api/passkey/login/options", { method: "POST" });
      const optionsJSON = await optionsResponse.json();
      if (!optionsResponse.ok) {
        throw new Error(faceMessage(lang, optionsJSON.error ?? t.faceNotStarted));
      }
      const assertion = await startAuthentication({ optionsJSON });
      const verifyResponse = await fetch("/api/passkey/login/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(assertion),
      });
      const verified = await verifyResponse.json();
      if (!verifyResponse.ok) {
        throw new Error(faceMessage(lang, verified.error ?? t.faceNoMatch));
      }
      router.push("/dashboard");
      router.refresh();
    } catch (caught) {
      setError(faceMessage(lang, faceIdError(caught, lang)));
      setPending(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={signIn}
        disabled={pending}
        className="c2-tap flex w-full items-center justify-center gap-2 rounded-[22px] bg-chile px-4 text-[15px] font-semibold text-ink disabled:opacity-60"
      >
        <ScanFace size={22} aria-hidden />
        {pending ? t.faceIdWaiting : t.faceId}
      </button>
      {error ? <p className="mt-3 rounded-[22px] bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
    </div>
  );
}

function faceIdError(error: unknown, lang: Lang): string {
  const t = dict(lang).login;
  const name = error && typeof error === "object" && "name" in error ? String(error.name) : "";
  if (name === "NotAllowedError") return t.faceCancelled;
  if (name === "NotSupportedError") return t.faceUnsupported;
  if (error instanceof Error && error.message && !error.message.startsWith("The operation")) {
    return error.message;
  }
  return t.faceUnfinished;
}

function faceMessage(lang: Lang, error: string): string {
  const t = dict(lang).login;
  const known: Record<string, string> = {
    "This browser cannot use Face ID. Sign in with your password.": t.faceBrowser,
    "Face ID sign-in did not start.": t.faceNotStarted,
    "Face ID did not match.": t.faceNoMatch,
    "Face ID was cancelled. You can use your password.": t.faceCancelled,
    "This browser cannot use Face ID.": t.faceUnsupported,
    "Face ID did not finish. Use your password.": t.faceUnfinished,
    "Face ID sign-in expired. Try again.": t.faceExpired,
    "No Face ID passkey matched this iPhone. Sign in with your password.": t.faceNoPasskey,
  };
  return known[error] ?? error;
}
