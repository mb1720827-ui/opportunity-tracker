"use client";

import { primaryButton } from "./ui";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto flex max-w-md flex-col items-start gap-4 px-5 py-16">
      <h1 className="text-3xl">This page didn&apos;t load</h1>
      <p>Check your internet connection, then try again. Your holdings and alerts are safe.</p>
      <button type="button" onClick={reset} className={primaryButton}>
        Try again
      </button>
    </main>
  );
}
