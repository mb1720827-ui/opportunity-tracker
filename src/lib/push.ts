import type { SupabaseClient } from "@supabase/supabase-js";
import webpush from "web-push";

// Endpoints come from browsers, so anything but their push services is refused: the sender must never be made to call
// arbitrary hosts. The same rule is a CHECK constraint on opp_push_subscriptions.endpoint.
const HOSTS = ["fcm.googleapis.com", "updates.push.services.mozilla.com"];
const SUFFIXES = [".push.apple.com", ".notify.windows.com"];

export function isPushEndpoint(endpoint: string): boolean {
  if (!URL.canParse(endpoint)) return false;
  const url = new URL(endpoint);
  return url.protocol === "https:" && !url.port && !url.username && (HOSTS.includes(url.hostname) || SUFFIXES.some((s) => url.hostname.endsWith(s)));
}

/** Sends to every device the signed-in user turned alerts on for, and forgets devices that are gone. Returns how many it reached. */
export async function notify(supabase: SupabaseClient, message: { title: string; body: string; url: string }): Promise<number> {
  const { NEXT_PUBLIC_VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_SUBJECT: subject } = process.env;
  if (!publicKey || !privateKey || !subject) throw new Error("Set the VAPID keys in .env.local (see .env.example).");
  const { data, error } = await supabase.from("opp_push_subscriptions").select("endpoint, p256dh, auth");
  if (error) throw new Error(`Couldn't read your devices: ${error.message}`);
  let sent = 0;
  for (const { endpoint, p256dh, auth } of data.filter((d) => isPushEndpoint(d.endpoint))) {
    try {
      await webpush.sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify(message), { TTL: 86_400, vapidDetails: { subject, publicKey, privateKey } });
      sent++;
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) await supabase.from("opp_push_subscriptions").delete().eq("endpoint", endpoint);
      else console.error(`A device didn't get the alert (${status ?? err}).`);
    }
  }
  return sent;
}
