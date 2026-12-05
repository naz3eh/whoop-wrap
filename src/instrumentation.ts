import { resolveBases } from "@/lib/env";

// Runs once when the server starts: a production server with a WHOOP base override that is not
// the official host throws here instead of serving.
export function register() {
  resolveBases();
}
