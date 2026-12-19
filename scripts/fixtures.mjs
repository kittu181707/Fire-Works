// Create local speech for the training exercise. No cloud requests or stored API keys.
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
const raw = readFileSync("src/drill.json", "utf8");
const rows = JSON.parse(raw);
const dir = resolve("public/voices");
const stamp = createHash("sha256").update(raw).digest("hex");
const ready = resolve(dir, ".generated");
const clip = (row) => resolve(dir, row.id + ".wav");
if (
  !process.argv.includes("--force") &&
  existsSync(ready) &&
  readFileSync(ready, "utf8") === stamp &&
  rows.every((row) => existsSync(clip(row)))
)
  process.exit(0);
mkdirSync(dir, { recursive: true });
if (process.platform === "win32") {
  execFileSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-File",
      resolve("scripts/voices.ps1"),
      dir,
    ],
    { stdio: "inherit" },
  );
} else {
  for (const row of rows) {
    if (process.platform === "darwin")
      execFileSync("say", [
        "--file-format=WAVE",
        "--data-format=LEI16@22050",
        "-r",
        "195",
        "-o",
        clip(row),
        row.text,
      ]);
    else
      execFileSync("espeak-ng", [
        "-s",
        "174",
        "-v",
        row.from === "Command" ? "en-us+f3" : "en-us",
        "-w",
        clip(row),
        row.text,
      ]);
  }
}
writeFileSync(ready, stamp);
