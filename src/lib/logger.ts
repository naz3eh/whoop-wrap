// The only place the server writes logs. Only allow-listed fields are printed, so tokens,
// records, names and URLs with tokens can never reach a log line.

const ALLOWED = ["event", "endpoint", "status", "attempt", "waitMs", "remaining", "revoked"] as const;
type Field = (typeof ALLOWED)[number];
export type LogFields = Partial<Record<Field, string | number | boolean>>;

export function sanitize(fields: Record<string, unknown>): LogFields {
  const out: LogFields = {};
  for (const k of ALLOWED) {
    const v = fields[k];
    if (typeof v === "number" || typeof v === "boolean") out[k] = v;
    else if (typeof v === "string") out[k] = v.slice(0, 64).replace(/[^\w.:/-]/g, "");
  }
  return out;
}

export function log(fields: LogFields & Record<string, unknown>): void {
  if (process.env.NODE_ENV === "test") return;
  // eslint-disable-next-line no-console
  console.info(JSON.stringify(sanitize(fields)));
}
