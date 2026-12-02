"use client";

import { useActionState } from "react";
import type { loginAction } from "@/app/actions/auth";
import { SearchField } from "@/components/design/search-field";

type Props = {
  action: typeof loginAction;
  preview?: boolean;
};

export function LoginForm({ action, preview }: Props) {
  const [state, formAction, pending] = useActionState(action, undefined);

  return (
    <form action={formAction} className="mt-4 space-y-4">
      {preview && <input type="hidden" name="from" value="/concepto-2" />}
      <label className="block">
        <span className="text-sm font-medium">Email</span>
        <SearchField
          name="email"
          type="email"
          autoComplete="username"
          required
          defaultValue="owner@chilakil.com"
          className="mt-1.5"
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium">Password</span>
        <SearchField
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="mt-1.5"
        />
      </label>
      {state?.error ? (
        <p className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="flex w-full items-center justify-center rounded-2xl bg-ink px-4 text-base font-extrabold text-white disabled:opacity-60"
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
