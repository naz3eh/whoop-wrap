"use client";

import { useEffect, useState } from "react";

const MESSAGES: Record<string, string> = {
  denied: "You didn't give access, so nothing was read. Sign in again whenever you like.",
  expired: "Your WHOOP session ended. Sign in again to rebuild your cards.",
  state: "That sign-in took too long or came from another tab. Please sign in again.",
  failed: "WHOOP didn't finish the sign-in. Wait a minute, then try again.",
  config: "Sign-in isn't set up on this site yet. The demo still works.",
  disconnected: "Disconnected. Access was revoked at WHOOP and this browser was cleared.",
  disconnected_local: "Disconnected here and this browser was cleared. WHOOP didn't confirm the revoke, so you can also remove access in the WHOOP app.",
};

/** One-line status from the URL (?error=... or ?status=...), shown after a redirect. */
export function Notice() {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const key = q.get("error") ?? q.get("status");
    // Reading the URL once after a redirect is a one-off sync from outside React.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (key && MESSAGES[key]) setText(MESSAGES[key]);
  }, []);
  if (!text) return null;
  return (
    <p role="status" className="rounded-2xl bg-[#262626] px-4 py-3 text-base text-cream">
      {text}
    </p>
  );
}
