"use client";

import { useEffect, useState } from "react";
import { removePush, savePush, type FormState } from "./actions";
import { primaryButton, quietButton } from "./ui";

type Status = "checking" | "unsupported" | "blocked" | "off" | "on";
const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

export function PushToggle() {
  const [status, setStatus] = useState<Status>("checking");
  const [result, setResult] = useState<FormState>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !PUBLIC_KEY) return setStatus("unsupported");
      if (Notification.permission === "denied") return setStatus("blocked");
      const registration = await navigator.serviceWorker.register("/sw.js");
      setStatus((await registration.pushManager.getSubscription()) ? "on" : "off");
    })().catch(() => setStatus("unsupported"));
  }, []);

  async function turnOn() {
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return setStatus(permission === "denied" ? "blocked" : "off");
      const registration = await navigator.serviceWorker.ready;
      const sub = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: PUBLIC_KEY });
      const { keys } = sub.toJSON();
      setResult(await savePush({ endpoint: sub.endpoint, p256dh: keys?.p256dh ?? "", auth: keys?.auth ?? "" }));
      setStatus("on");
    } catch {
      setResult({ error: "This browser couldn't turn on alerts." });
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    try {
      const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
      if (sub) {
        setResult(await removePush(sub.endpoint));
        await sub.unsubscribe();
      }
      setStatus("off");
    } catch {
      setResult({ error: "Couldn't turn off alerts. Try again." });
    } finally {
      setBusy(false);
    }
  }

  if (status === "checking") return null;
  return (
    <section className="flex flex-col items-start gap-2">
      {status === "unsupported" && <p className="text-muted">This browser can&apos;t receive alerts. On iPhone, add this app to your home screen first, then open it from there.</p>}
      {status === "blocked" && <p className="text-muted">Alerts are blocked for this site. Allow notifications in your browser&apos;s site settings.</p>}
      {status === "off" && (
        <>
          <p>Get high-impact news about what you hold on this device.</p>
          <button type="button" onClick={turnOn} disabled={busy} className={primaryButton}>
            Turn on alerts
          </button>
        </>
      )}
      {status === "on" && (
        <button type="button" onClick={turnOff} disabled={busy} className={quietButton}>
          Turn off alerts on this device
        </button>
      )}
      {result.error && <p role="alert" className="font-semibold text-down">{result.error}</p>}
      {result.message && <p role="status">{result.message}</p>}
    </section>
  );
}
