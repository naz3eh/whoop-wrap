import { spawn, type ChildProcess } from "node:child_process";
import net from "node:net";

// Finds a running site or starts `next dev` on a free port, for the render scripts.

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, () => {
      const addr = srv.address();
      srv.close(() => (typeof addr === "object" && addr ? resolve(addr.port) : reject(new Error("no port"))));
    });
  });
}

async function alive(base: string): Promise<boolean> {
  try {
    const r = await fetch(`${base}/api/card/summary?demo=steady&size=og`, { signal: AbortSignal.timeout(20_000) });
    return r.ok && r.headers.get("content-type") === "image/png";
  } catch {
    return false;
  }
}

export async function withServer<T>(fn: (base: string) => Promise<T>): Promise<T> {
  const given = process.env.RENDER_BASE_URL;
  for (const base of [given, "http://localhost:3000"].filter(Boolean) as string[]) {
    if (await alive(base)) return fn(base);
  }
  const port = await freePort();
  const base = `http://localhost:${port}`;
  console.log(`starting next dev on ${base}`);
  const child: ChildProcess = spawn("npx", ["next", "dev", "-p", String(port)], { stdio: "ignore", env: { ...process.env } });
  try {
    const deadline = Date.now() + 120_000;
    while (!(await alive(base))) {
      if (Date.now() > deadline) throw new Error("server did not start");
      await new Promise((r) => setTimeout(r, 1000));
    }
    return await fn(base);
  } finally {
    child.kill("SIGTERM");
  }
}
