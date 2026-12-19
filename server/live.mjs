import { fork } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
export function local(req) {
  return (
    ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
      req.socket.remoteAddress,
    ) &&
    /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host) &&
    (!req.headers.origin || req.headers.origin === "http://" + req.headers.host)
  );
}
export async function readBody(req, limit) {
  const size = Number(req.headers["content-length"]);
  if (!Number.isInteger(size) || size < 0 || size > limit)
    throw Error("Invalid length");
  const chunks = [];
  let count = 0;
  for await (const chunk of req) {
    count += chunk.length;
    if (count > size) throw Error("Excess data");
    chunks.push(chunk);
  }
  if (count !== size) throw Error("Truncated");
  return Buffer.concat(chunks);
}
export function live(server) {
  const sessions = new Map();
  function dispose(id) {
    const s = sessions.get(id);
    if (!s) return;
    sessions.delete(id);
    clearTimeout(s.timer);
    s.child.kill();
  }
  server.httpServer?.once("close", () => {
    for (const id of sessions.keys()) dispose(id);
  });
  server.middlewares.use("/api/live", async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    function reply(status, data) {
      res.statusCode = status;
      res.end(JSON.stringify(data));
    }
    if (
      !local(req) ||
      req.method !== "POST" ||
      req.headers["content-type"] !== "application/octet-stream"
    )
      return reply(403, { error: "Local recording only." });
    let id = req.headers["x-stream-id"];
    try {
      if (!id) {
        if (!existsSync(".models/bpe.vocab"))
          return reply(503, { error: "Install the speech model first." });
        if (sessions.size >= 2)
          return reply(429, { error: "Local decoders busy." });
        id = randomUUID();
        const child = fork(
          fileURLToPath(new URL("./stream-worker.mjs", import.meta.url)),
          [],
          {
            serialization: "advanced",
            stdio: ["ignore", "ignore", "ignore", "ipc"],
            execArgv: [],
          },
        );
        const s = {
          child,
          timer: setTimeout(() => dispose(id), 120000),
          next: 0,
        };
        sessions.set(id, s);
        child.once("exit", () => dispose(id));
        child.on("error", () => dispose(id));
        return reply(200, { id });
      }
      const s = sessions.get(id);
      if (!s || s.busy || Number(req.headers["x-sequence"]) !== s.next)
        return reply(409, { error: "Stream interrupted." });
      s.busy = true;
      const bytes = await readBody(req, 22050 * 4 * 2);
      if (!bytes.length) {
        dispose(id);
        return reply(200, {});
      }
      if (bytes.length % 4 || s.next++ > 190) throw Error();
      const result = await new Promise((resolve, reject) => {
        const end = () => reject(Error("Decoder closed"));
        s.child.once("exit", end);
        s.child.once("message", (m) => {
          s.child.off("exit", end);
          resolve(m);
        });
        s.child.send(bytes);
      });
      s.busy = false;
      reply(200, result);
    } catch {
      dispose(id);
      reply(503, { error: "Live transcript interrupted." });
    }
  });
}
