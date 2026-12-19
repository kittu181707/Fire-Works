const { chromium } = require(process.env.OVERHEAR_PLAYWRIGHT || "playwright");
const assert = require("node:assert/strict");
if (process.argv[2] !== "--one-synthetic-review")
  throw Error("Explicit opt-in required");
process.env.OVERHEAR_NEXUS = "1";
(async () => {
  const { createServer } = await import("vite");
  const server = await createServer({
    server: { host: "127.0.0.1", port: 5198, strictPort: true },
  });
  await server.listen();
  let browser;
  try {
    browser = await chromium.launch({ channel: "msedge" });
    const p = await browser.newPage();
    p.setDefaultTimeout(15000);
    let requests = 0;
    p.on("request", (r) => {
      if (r.method() === "POST" && r.url().endsWith("/api/assist")) requests++;
    });
    await p.goto(server.resolvedUrls.local[0]);
    await p.locator("#reconstruct summary").click();
    await p.locator(".assist input").check();
    const response = p.waitForResponse(
      (r) => r.url().endsWith("/api/assist") && r.request().method() === "POST",
      { timeout: 95000 },
    );
    await p.getByRole("button", { name: "Generate draft" }).click();
    const res = await response;
    const data = await res.json();
    if (!res.ok) throw Error(data.error);
    console.log(JSON.stringify(data));
    assert.equal(requests, 1);
    assert.equal(data.model, "Nexus Auto");
    assert.equal(data.items.find((i) => i.callId === "distress").replyId, null);
    assert.equal(data.items.find((i) => i.callId === "water").replyId, "line");
    await p.locator(".assist section").waitFor();
    await p.locator(".assist section button").first().click();
    await p.getByRole("button", { name: "Pause", exact: true }).waitFor();
    const download = p.waitForEvent("download");
    await p.getByRole("button", { name: "Export review" }).click();
    const md = require("fs").readFileSync(
      await (await download).path(),
      "utf8",
    );
    assert(md.includes("Nexus Auto") && md.includes("#tx-distress"));
    if (process.env.OVERHEAR_PROOF)
      await p
        .locator(".assist")
        .screenshot({ path: process.env.OVERHEAR_PROOF });
    await p.getByRole("button", { name: "Confirm match" }).first().click();
    assert.equal(await p.locator(".assist section").count(), 0);
    console.log(
      "One request, correct pair, Mayday unresolved, evidence playback, export and edit invalidation passed.",
    );
  } finally {
    await browser?.close();
    await server.close();
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
