"use client";

import { useActionState, useRef, useState } from "react";
import type { Match } from "@/lib/prices";
import { addItem, search, type FormState } from "./actions";
import { BankPick } from "./bank-pick";
import { clothButton, input, primaryButton, quietButton } from "./ui";

const MARKET = { ngx: "Nigeria", us: "US", crypto: "Crypto" } as const;
const IDEAS = ["CBN interest rate", "Naira exchange rate", "Oil price"];
const topic = (name: string): Match => ({ market: "topic", ref: name.toLowerCase(), symbol: name, name });

/** The add button sits on the cloth on Home and on white on Holdings. */
export function AddItem({ onWhite = false }: { onWhite?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Match[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState<Match | null>(null);
  const [open, setOpen] = useState(false); // bank prices load only once the dialog is open

  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, form) => {
    const result = await addItem(prev, form);
    if (!result.error) dialog.current?.close();
    return result;
  }, {});

  function type(text: string) {
    setQuery(text);
    setResults(null);
    setFailed(false);
    setPicked(null);
    const q = text.trim();
    latest.current = q;
    clearTimeout(timer.current);
    if (q.length < 2) return;
    timer.current = setTimeout(async () => {
      try {
        const found = await search(q);
        if (latest.current === q) setResults(found);
      } catch {
        if (latest.current === q) setFailed(true);
      }
    }, 350);
  }

  const option = "flex w-full items-baseline justify-between gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-wash";
  const q = query.trim();
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
        className={onWhite ? primaryButton : clothButton}
      >
        Add a holding or topic
      </button>
      <dialog
        ref={dialog}
        onClose={() => {
          type("");
          setOpen(false);
        }} aria-labelledby="add-title" className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl bg-white p-5 text-ink">
        <div className="flex items-start justify-between gap-3">
          <h2 id="add-title" className="text-2xl">
            {picked ? picked.name : "Add a holding or topic"}
          </h2>
          <button type="button" onClick={() => dialog.current?.close()} className="rounded-lg px-3 py-1.5 font-semibold hover:bg-wash">
            Close
          </button>
        </div>

        {!picked && (
          <div className="mt-4">
            {open && q.length < 2 && <BankPick onDone={() => dialog.current?.close()} />}
            <label className="flex flex-col gap-1.5 font-semibold">
              Company, ticker, coin or topic
              <input autoFocus value={query} onChange={(e) => type(e.target.value)} maxLength={60} autoComplete="off" className={input} />
            </label>
            <div aria-live="polite" className="mt-3 flex min-h-40 flex-col">
              {q.length < 2 && (
                <>
                  <p className="px-3 text-sm text-muted">Topics worth following:</p>
                  {IDEAS.map((name) => (
                    <button key={name} type="button" onClick={() => setPicked(topic(name))} className={option}>
                      <span className="font-semibold">{name}</span>
                    </button>
                  ))}
                </>
              )}
              {q.length >= 2 && !results && !failed && <p className="px-3 py-2.5 text-muted">Searching…</p>}
              {failed && <p className="px-3 py-2.5 text-down">The search didn&apos;t load. Check your internet, then type again.</p>}
              {results?.map((m) => (
                <button key={`${m.market}:${m.ref}`} type="button" onClick={() => setPicked(m)} className={option}>
                  <span className="min-w-0">
                    <span className="font-semibold">{m.symbol}</span> {m.name}
                  </span>
                  <span className="shrink-0 text-sm text-muted">{m.market !== "topic" && MARKET[m.market]}</span>
                </button>
              ))}
              {q.length >= 2 && (results || failed) && (
                <button type="button" onClick={() => setPicked(topic(q))} className={option}>
                  <span>
                    Follow news about <span className="font-semibold">{q}</span>
                  </span>
                  <span className="shrink-0 text-sm text-muted">Topic</span>
                </button>
              )}
            </div>
          </div>
        )}

        {picked && (
          <form action={action} className="mt-4 flex flex-col gap-4">
            {(["market", "ref", "symbol", "name"] as const).map((k) => (
              <input key={k} type="hidden" name={k} value={picked[k]} />
            ))}
            {picked.sector && <input type="hidden" name="sector" value={picked.sector} />}
            {picked.market === "topic" ? <p>You&apos;ll see stories about this, and how they reach what you hold.</p> : <Amounts market={picked.market} />}
            {state.error && (
              <p role="alert" className="font-semibold text-down">
                {state.error}
              </p>
            )}
            <div className="flex gap-3">
              <button disabled={pending} className={primaryButton}>
                {pending ? "Adding…" : `Add ${picked.symbol}`}
              </button>
              <button type="button" onClick={() => setPicked(null)} className={quietButton}>
                Back
              </button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}

export function Amounts({ market, quantity, cost }: { market: "ngx" | "us" | "crypto"; quantity?: number | null; cost?: number | null }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 font-semibold">
          How many you hold
          <input name="quantity" inputMode="decimal" autoComplete="off" defaultValue={quantity ?? ""} className={input} />
        </label>
        <label className="flex flex-col gap-1.5 font-semibold">
          Average price paid ({market === "ngx" ? "₦" : "$"})
          <input name="cost" inputMode="decimal" autoComplete="off" defaultValue={cost ?? ""} className={input} />
        </label>
      </div>
      <p className="text-sm text-muted">Leave both empty to follow it without holding it.</p>
    </div>
  );
}
