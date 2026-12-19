const { chromium } = require(process.env.OVERHEAR_PLAYWRIGHT || "playwright");
const path = require("node:path");
process.env.OVERHEAR_ENABLE_AI = "0";
const assert = require("node:assert/strict"),
  fs = require("fs");
(async () => {
  const vite = await import("vite"),
    server = await vite.createServer({
      server: { host: "127.0.0.1", port: 5197 },
      logLevel: "error",
    });
  await server.listen();
  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      channel: process.env.OVERHEAR_BROWSER || "msedge",
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
        "--use-file-for-fake-audio-capture=" +
          path.resolve("public/voices/distress.wav"),
      ],
    });
    const p = await browser.newPage({ viewport: { width: 1366, height: 920 } });
    p.setDefaultTimeout(9000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const btn = (name) => p.getByRole("button", { name, exact: true });
    await p.goto(
      require("url").pathToFileURL(process.cwd() + "/dist/Overhear.html").href,
    );
    await btn("Truck 4").click();
    await btn("Confirm match").first().click();
    await p.locator(".roster summary").click();
    await p.getByLabel("Exercise roster").fill("Truck 4, Engine 77");
    await p.getByText("No transmission detected").waitFor();
    const done = p.waitForEvent("download");
    await btn("Export review").click();
    const report = fs.readFileSync(await (await done).path(), "utf8");
    assert(
      report.includes("Engine 77") &&
        report.includes("1 confirmed") &&
        report.includes("#tx-distress"),
    );
    await btn("Undo review").click();
    await p.locator("#reconstruct summary").click();
    await p.getByRole("switch").click();
    await btn("Forward five seconds").click();
    const playable = p.waitForEvent("download");
    await btn("Download playable report").click();
    const html = fs.readFileSync(await (await playable).path(), "utf8");
    assert(!html.includes("tx-distress") && html.includes("tx-arrive"));
    const evidence = await browser.newPage();
    await evidence.setContent(html);
    await evidence
      .locator("audio")
      .last()
      .evaluate(async (a) => {
        await a.play();
        a.pause();
        if (a.duration > 5.01 || a.duration < 4.99) throw Error("cutoff");
      });
    await evidence.close();
    await p.getByRole("switch").click();
    await p.locator("#reconstruct summary").click();
    console.log("Playable report OK");
    await btn("Unclear").click();
    assert.equal(await btn("Confirm match").count(), 0);
    await btn("Engine 3").click();
    await btn("Jump to Mayday").click();
    await p.waitForTimeout(350);
    if (process.env.OVERHEAR_PREVIEW)
      await p.screenshot({
        path: process.env.OVERHEAR_PREVIEW,
        fullPage: true,
      });
    for (const width of [390, 768, 1280]) {
      await p.setViewportSize({ width, height: 844 });
      assert.equal(
        await p.evaluate(() => document.body.scrollWidth - innerWidth),
        0,
        "overflow " + width,
      );
    }
    console.log("Offline OK");
    await p.goto(server.resolvedUrls.local[0]);
    await btn("Analyze audio").click();
    await btn("Files").click();
    const upload = p.locator("input[type=file]");
    await upload
      .first()
      .setInputFiles({
        name: "bad.wav",
        mimeType: "audio/wav",
        buffer: Buffer.from("broken"),
      });
    await btn("Transcribe and review").click();
    await p.getByRole("alert").waitFor();
    await upload
      .first()
      .setInputFiles(
        process.env.OVERHEAR_SAMPLE || "public/voices/distress.wav",
      );
    await btn("Transcribe and review").click();
    await p.locator(".notice").waitFor({ timeout: 60000 });
    console.log("file", await p.locator(".notice").innerText());
    await p.locator('button[aria-label^="Correct transcript"]').first().click();
    await p
      .getByRole("textbox", { name: "Transcript", exact: true })
      .fill("Truck four we have a PAR");
    await btn("Save and review").click();
    await p.locator(".roster summary").click();
    await p
      .getByText(/Check PAR/)
      .first()
      .click();
    console.log("correction OK");
    await p.locator("#reconstruct summary").click();
    await p.locator("#reconstruct textarea").fill("Replay before confirming.");
    await btn("Sessions").click();
    await btn("Save snapshot").click();
    await p.getByText("Review saved on this device.").waitFor();
    await p.reload();
    await btn("Sessions").click();
    await p.locator(".vault>div button").first().click();
    await p.locator("#reconstruct summary").click();
    assert.equal(
      await p.locator("#reconstruct textarea").inputValue(),
      "Replay before confirming.",
    );
    await p.locator(".roster summary").click();
    await p
      .getByText(/Check PAR/)
      .first()
      .click();
    console.log("restored recorded audio and corrections");
    await btn("Analyze audio").click();
    await btn("Files").click();
    await upload.first().setInputFiles("public/voices/water.wav");
    await upload.last().setInputFiles("public/voices/line.wav");
    await p.getByRole("spinbutton").fill("5");
    await btn("Transcribe and review").click();
    await p
      .locator(".notice")
      .getByText(/Channel B starts at 5/)
      .waitFor({ timeout: 60000 });
    console.log("offset OK", await p.locator(".notice").innerText());
    await btn("Analyze audio").click();
    await btn("Microphone").click();
    const t0 = Date.now();
    await btn("Start recording").click();
    await p
      .locator(".live .alerttext")
      .first()
      .waitFor({ timeout: 32000 })
      .catch(async (e) => {
        console.error(await p.locator(".sourceBox").innerText());
        throw e;
      });
    console.log(
      "Fake microphone first provisional Mayday ms since click",
      Date.now() - t0,
    );
    await p.locator(".mic").click();
    await btn("Transcribe and review").click();
    await p
      .getByRole("heading", { name: "Microphone exercise" })
      .waitFor({ timeout: 45000 });
    console.log("Microphone OK");
    await btn("Back to annotated drill").click();
    await p.getByRole("switch").click();
    assert.equal(await p.locator(".entry").count(), 0);
    await p.getByRole("switch").click();
    const stages = [];
    await p.route("**/api/assist", (route) => {
      const req = route.request();
      if (req.method() === "GET")
        return route.fulfill({ json: { enabled: true } });
      const { stage, packet } = req.postDataJSON();
      stages.push(stage);
      const id = packet.events[0].id;
      return route.fulfill({
        json:
          stage === "open"
            ? {
                provider: "Fireworks",
                model: "simulated-open",
                ms: 5,
                items: [
                  {
                    id,
                    kind: "info",
                    detail: "Warehouse drill",
                    sender: "Command",
                    recipient: null,
                  },
                ],
              }
            : {
                provider: "OpenAI",
                model: "simulated-closed",
                ms: 10,
                items: [],
                draft: [{ text: "Simulated review", ids: [id] }],
              },
      });
    });
    await p.reload();
    await p.locator("#reconstruct summary").click();
    await p.locator(".assist input").check();
    await btn("Generate draft").click();
    await p
      .getByText(/Simulated review/)
      .first()
      .waitFor();
    assert.deepEqual(stages, ["nexus"]);
    await btn("Confirm match").first().click();
    assert.equal(await p.getByText(/Simulated review/).count(), 0);
    console.log("Simulated CLI review OK");
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    await server.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
