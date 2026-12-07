import { refusedOverride } from "@/lib/env";
import { log } from "@/lib/logger";

// Runs once when a server instance starts. A production server with a WHOOP base override that
// is not the official host logs it and serves with sign-in turned off. It must not throw: a
// throw here fails every dynamic route, demo cards included.
export function register() {
  const name = refusedOverride();
  if (name) log({ event: "whoop_base_override_refused", endpoint: name });
}
