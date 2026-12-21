"use client";

import { useActionState } from "react";
import { signIn, type FormState } from "./actions";
import { input, primaryButton } from "./ui";

export function AuthForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(signIn, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5 font-semibold">
        Email
        <input name="email" type="email" autoComplete="email" required defaultValue={state.value} className={input} />
      </label>
      <label className="flex flex-col gap-1.5 font-semibold">
        Password
        <input name="password" type="password" autoComplete="current-password" required className={input} />
      </label>
      {state.error && (
        <p role="alert" className="font-semibold text-down">
          {state.error}
        </p>
      )}
      <button disabled={pending} className={primaryButton}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
      <p className="text-sm text-muted">Use the same email and password as Stride and Takeaway.</p>
    </form>
  );
}
