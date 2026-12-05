import type { Metadata } from "next";
import { readSession } from "@/lib/auth/session";
import { oauthConfig } from "@/lib/env";
import { WrapClient } from "./WrapClient";

export const metadata: Metadata = { title: "Your wrap", robots: { index: false, follow: false } };

/** Reads the session on the server and passes only the first name (or nothing) to the browser. */
export default async function WrapPage() {
  const cfg = oauthConfig();
  const session = cfg ? await readSession(cfg) : null;
  return <WrapClient signedIn={session !== null} firstName={session?.firstName ?? null} />;
}
