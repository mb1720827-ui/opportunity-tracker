"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { askWhatIf, type FormState } from "../../actions";
import { input, primaryButton } from "../../ui";

export function Ask({ left }: { left: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(askWhatIf, {});
  return (
    <form action={action} className="mt-5 flex flex-col gap-3">
      <label className="flex flex-col gap-1.5">
        <span className="font-semibold">Your question</span>
        <textarea
          name="question"
          required
          minLength={5}
          maxLength={300}
          rows={3}
          defaultValue={state.value}
          placeholder="What if the CBN cuts its rate in February?"
          className={input}
        />
      </label>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-muted">{left} left today</span>
        <button type="submit" disabled={pending || left === 0} className={primaryButton}>
          {pending ? "Sending…" : "Ask"}
        </button>
      </div>
      {state.error && (
        <p role="alert" className="font-semibold text-down">
          {state.error}
        </p>
      )}
      {state.message && <p role="status">{state.message}</p>}
    </form>
  );
}

/** While a question waits for the worker, look again every 15 seconds so the answer shows up on its own. */
export function RefreshWhileWaiting() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 15_000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
