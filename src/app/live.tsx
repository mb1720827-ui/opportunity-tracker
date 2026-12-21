"use client";

import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import { checkNews, updatePrices } from "./actions";
import { clothButton } from "./ui";

/** Refreshes old prices when the page opens, and keeps the page current while the worker is checking the news. */
export function Live({ pricesOld, checking }: { pricesOld: boolean; checking: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  useEffect(() => {
    if (pricesOld) void updatePrices().catch(() => undefined); // offline: the page keeps the last prices
  }, [pricesOld]);
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), checking ? 15_000 : 5 * 60_000);
    return () => clearInterval(timer);
  }, [router, checking]);
  return (
    <button type="button" disabled={pending || checking} onClick={() => start(() => checkNews())} className={clothButton}>
      {pending || checking ? "Checking the news…" : "Check the news now"}
    </button>
  );
}
