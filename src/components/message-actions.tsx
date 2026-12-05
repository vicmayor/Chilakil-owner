"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { approveMessage, rejectMessage, saveDraft } from "@/app/actions/messages";
import { dict, type Lang } from "@/lib/i18n";

function BusyButton({
  children,
  className,
  formAction,
}: {
  children: React.ReactNode;
  className: string;
  formAction?: (formData: FormData) => void | Promise<void>;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" formAction={formAction} disabled={pending} className={className}>
      {pending ? "…" : children}
    </button>
  );
}

export function MessageActions({
  id,
  initialReply,
  lang,
}: {
  id: string;
  initialReply: string;
  lang: Lang;
}) {
  const [reply, setReply] = useState(initialReply);
  const t = dict(lang).messages;

  return (
    <form className="mt-3 space-y-3">
      <input type="hidden" name="id" value={id} />
      <label className="block">
        <span className="text-[13px] font-medium text-muted">{t.reply}</span>
        <textarea
          name="reply"
          value={reply}
          onChange={(event) => setReply(event.target.value)}
          required
          className="mt-1 w-full rounded-[22px] border border-line bg-paper px-3 py-3 text-[15px] leading-6 outline-none focus:ring-2 focus:ring-chile"
        />
      </label>
      <BusyButton
        formAction={approveMessage}
        className="c2-tap flex w-full items-center justify-center rounded-full bg-ink text-[15px] font-semibold text-chile"
      >
        {t.approve}
      </BusyButton>
      <BusyButton
        formAction={saveDraft}
        className="c2-tap flex w-full items-center justify-center rounded-full border border-line bg-card text-sm font-semibold"
      >
        {t.saveDraft}
      </BusyButton>
      <BusyButton
        formAction={rejectMessage}
        className="c2-tap flex w-full items-center justify-center rounded-full bg-danger-soft text-sm font-semibold text-danger"
      >
        {t.reject}
      </BusyButton>
    </form>
  );
}
