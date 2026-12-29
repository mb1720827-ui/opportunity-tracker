"use client";

import { Fragment, useSyncExternalStore, type ReactNode } from "react";

const KEY = "opp-picks";
const CHANGED = "opp-picks-changed";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGED, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGED, onChange);
  };
}
function read(): string {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return ""; // storage is blocked in some private windows
  }
}

/** Lets a visitor pick what they own. The picks never leave their device. */
export function Picker({ choices, stories }: { choices: string[]; stories: { id: string; about: string[]; story: ReactNode }[] }) {
  const saved = useSyncExternalStore(subscribe, read, () => "");
  const picks = saved.split("|").filter((p) => choices.includes(p));
  const shown = picks.length ? stories.filter((s) => s.about.some((a) => picks.includes(a))) : stories;

  function toggle(choice: string) {
    const next = picks.includes(choice) ? picks.filter((p) => p !== choice) : [...picks, choice];
    try {
      localStorage.setItem(KEY, next.join("|"));
    } catch {
      return;
    }
    window.dispatchEvent(new Event(CHANGED));
  }

  return (
    <>
      <ul aria-label="What you own or follow" className="mt-5 flex flex-wrap gap-2">
        {choices.map((c) => (
          <li key={c}>
            <button
              type="button"
              aria-pressed={picks.includes(c)}
              onClick={() => toggle(c)}
              className={`min-h-11 rounded-full px-3.5 py-2 font-semibold whitespace-nowrap ${picks.includes(c) ? "bg-cloth text-white" : "bg-wash text-ink hover:bg-rule"}`}
            >
              {c}
            </button>
          </li>
        ))}
      </ul>
      <h2 className="mt-7 text-2xl" aria-live="polite">
        {picks.length ? `${shown.length} of ${stories.length} stories reach your picks` : "Today's stories"}
      </h2>
      {shown.length ? (
        <ul className="divide-y divide-rule">
          {shown.map((s) => (
            <Fragment key={s.id}>{s.story}</Fragment>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-muted">Nothing in the news reaches your picks right now. Quiet days are normal.</p>
      )}
    </>
  );
}
