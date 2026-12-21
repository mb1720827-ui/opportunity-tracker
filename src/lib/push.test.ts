import { expect, it } from "vitest";
import { isPushEndpoint } from "./push";

it("only allows the browsers' push services", () => {
  for (const ok of ["https://fcm.googleapis.com/fcm/send/x", "https://web.push.apple.com/x", "https://db5p.notify.windows.com/w/?token=x"]) expect(isPushEndpoint(ok), ok).toBe(true);
  for (const bad of ["http://fcm.googleapis.com/x", "https://fcm.googleapis.com.evil.com/x", "https://evilnotify.windows.com.co/x", "https://localhost/x", "https://fcm.googleapis.com:444/x", "nope"]) expect(isPushEndpoint(bad), bad).toBe(false);
});
