"use client";

import { useActionState } from "react";
import type { loginAction } from "@/app/actions/auth";
import { SearchField } from "@/components/design/search-field";
import { dict, type Lang } from "@/lib/i18n";

type Props = {
  action: typeof loginAction;
  lang: Lang;
};

export function LoginForm({ action, lang }: Props) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const t = dict(lang).login;

  return (
    <form action={formAction} className="mt-4 space-y-4">
      <label className="block">
        <span className="text-sm font-medium">{t.email}</span>
        <SearchField
          name="email"
          type="email"
          autoComplete="username"
          required
          defaultValue="owner@chilakil.com"
          className="mt-1.5 rounded-[22px]"
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium">{t.password}</span>
        <SearchField
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="mt-1.5 rounded-[22px]"
        />
      </label>
      {state?.error ? (
        <p className="rounded-[22px] bg-danger-soft px-3 py-2 text-sm text-danger">{loginError(lang, state.error)}</p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="c2-tap flex w-full items-center justify-center rounded-full bg-ink px-4 text-[15px] font-semibold text-chile disabled:opacity-60"
      >
        {pending ? t.signingIn : t.signIn}
      </button>
    </form>
  );
}

function loginError(lang: Lang, error: string): string {
  const t = dict(lang).login;
  if (error === "Enter email and password.") return t.errMissing;
  if (error === "Those credentials do not match an owner account.") return t.errMismatch;
  return error;
}
