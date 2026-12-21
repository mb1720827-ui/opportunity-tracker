"use client";

import { useEffect, useState, useTransition } from "react";
import { money } from "@/lib/format";
import { parseAmount, sharesFromNaira, type BankRow } from "@/lib/holdings";
import { addBanks, bankPrices, type BankOption } from "./actions";
import { input, primaryButton } from "./ui";

/** Quick add for Nigerian banks: tap the ones you own, type shares or naira for each, add them all at once. */
export function BankPick({ onDone }: { onDone: () => void }) {
  const [banks, setBanks] = useState<BankOption[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [rows, setRows] = useState<BankRow[]>([]);
  const [error, setError] = useState<string | undefined>();
  const [pending, start] = useTransition();

  useEffect(() => {
    bankPrices().then(setBanks, () => setFailed(true));
  }, []);

  const toggle = (ref: string) => setRows((r) => (r.some((x) => x.ref === ref) ? r.filter((x) => x.ref !== ref) : [...r, { ref, amount: "", unit: "shares" }]));
  const change = (ref: string, patch: Partial<BankRow>) => setRows((r) => r.map((x) => (x.ref === ref ? { ...x, ...patch } : x)));

  function add() {
    setError(undefined);
    start(async () => {
      const result = await addBanks(rows);
      if (result.error) setError(result.error);
      else onDone();
    });
  }

  if (failed) return null; // the search below still works
  return (
    <section aria-labelledby="banks-title" className="mb-5 border-b border-rule pb-5">
      <h3 id="banks-title" className="font-sans text-base font-semibold">
        Nigerian banks: tap the ones you own
      </h3>
      {!banks ? (
        <p className="mt-2 text-sm text-muted">Getting today&apos;s bank prices…</p>
      ) : (
        <ul className="mt-2 flex flex-wrap gap-2">
          {banks.map((b) => {
            const on = rows.some((r) => r.ref === b.ref);
            return (
              <li key={b.ref}>
                <button
                  type="button"
                  disabled={b.held}
                  aria-pressed={on}
                  onClick={() => toggle(b.ref)}
                  className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${on ? "border-cloth bg-cloth text-white" : "border-field bg-white text-ink hover:bg-wash"} disabled:border-rule disabled:text-muted`}
                >
                  {b.name}
                  {b.held ? " · added" : b.price !== null ? ` ${money(b.price, "ngx")}` : ""}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {rows.length > 0 && banks && (
        <div className="mt-4 flex flex-col gap-3">
          {rows.map((r) => {
            const bank = banks.find((b) => b.ref === r.ref)!;
            const amount = parseAmount(r.amount);
            const shares = r.unit === "ngn" && amount && bank.price ? sharesFromNaira(amount, bank.price) : null;
            return (
              <div key={r.ref} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-2 gap-y-1">
                <label className="flex flex-col gap-1 font-semibold">
                  {bank.name}
                  <input
                    value={r.amount}
                    onChange={(e) => change(r.ref, { amount: e.target.value })}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder={r.unit === "ngn" ? "Amount in ₦" : "Number of shares"}
                    className={input}
                  />
                </label>
                <span role="group" aria-label={`${bank.name}: amount in`} className="flex rounded-lg border border-field p-0.5">
                  {(["shares", "ngn"] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      aria-pressed={r.unit === u}
                      onClick={() => change(r.ref, { unit: u })}
                      className={`rounded-md px-3 py-2 text-sm font-semibold ${r.unit === u ? "bg-cloth text-white" : "text-ink hover:bg-wash"}`}
                    >
                      {u === "shares" ? "Shares" : "₦"}
                    </button>
                  ))}
                </span>
                {shares !== null && bank.price !== null && (
                  <p className="col-span-2 text-sm text-muted">
                    {shares ? `About ${shares.toLocaleString("en-NG")} shares at ${money(bank.price, "ngx")}.` : `Less than one share at ${money(bank.price, "ngx")}.`} What you paid is taken as today&apos;s price.
                  </p>
                )}
              </div>
            );
          })}
          {error && (
            <p role="alert" className="font-semibold text-down">
              {error}
            </p>
          )}
          <button type="button" onClick={add} disabled={pending} className={`${primaryButton} self-start`}>
            {pending ? "Adding…" : `Add ${rows.length} ${rows.length === 1 ? "bank" : "banks"}`}
          </button>
        </div>
      )}
    </section>
  );
}
