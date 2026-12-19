import { live, local, readBody } from "./live.mjs";
import { installNexus } from "./nexus.mjs";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
const maxBytes = 90 * 22050 * 4;
let active = 0;
export function install(server) {
  live(server);
  installNexus(server);
  server.middlewares.use("/api/transcribe", async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    function fail(code, error) {
      res.statusCode = code;
      res.end(JSON.stringify({ error }));
    }
    if (!local(req)) return fail(403, "Use the local workspace.");
    if (
      req.method !== "POST" ||
      req.headers["content-type"] !== "application/octet-stream"
    )
      return fail(400, "Expected mono PCM.");
    if (!existsSync(".models/bpe.vocab"))
      return fail(503, "Run npm run model in the project folder first.");
    const size = Number(req.headers["content-length"]);
    if (!Number.isInteger(size) || size < 4 || size % 4 || size > maxBytes)
      return fail(413, "Use up to 90 seconds of audio.");
    if (active >= 2)
      return fail(429, "Both decoders are busy. Try again in a moment.");
    active++;
    try {
      const input = await readBody(req, maxBytes);
      if (input.length !== size) throw Error("Incomplete input");
      const output = await new Promise((resolve, reject) => {
        const child = execFile(
          process.execPath,
          ["server/worker.mjs"],
          { windowsHide: true, timeout: 120000 },
          (err, out) => (err ? reject(err) : resolve(out)),
        );
        res.once("close", () => {
          if (!res.writableEnded) child.kill();
        });
        child.stdin.on("error", reject);
        child.stdin.end(input);
      });
      res.end(output);
    } catch {
      if (!res.destroyed)
        fail(
          503,
          "Could not decode this track. Check the local model and try again.",
        );
    } finally {
      active--;
    }
  });
}
