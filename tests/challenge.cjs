const { chromium } = require(process.env.OVERHEAR_PLAYWRIGHT || "playwright");
const assert = require("node:assert/strict");
const fs = require("fs");
(async () => {
  const b = await chromium.launch({
    channel: process.env.OVERHEAR_BROWSER || "msedge",
  });
  try {
    const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
    const btn = (name) => p.getByRole("button", { name, exact: true });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(
      process.env.DRILL_URL ||
        require("url").pathToFileURL(process.cwd() + "/dist/Overhear.html")
          .href + "#challenge",
    );
    await btn("Play drill").waitFor();
    assert.equal(await p.locator(".scenario").count(), 0);
    assert(await btn("Truck 4").isDisabled());
    for (const width of [375, 768, 1280]) {
      await p.setViewportSize({ width, height: 900 });
      assert.equal(
        await p.evaluate(() => document.body.scrollWidth - innerWidth),
        0,
      );
    }
    if (process.env.CAPTURE) {
      await p.screenshot({ path: "docs/challenge.png" });
      const root = process.env.CAPTURE;

      await btn("Play drill").click();
      const begin = Date.now();
      let i = 0;
      async function record(until) {
        while (Date.now() - begin < until) {
          const time = Date.now() - begin;
          const file = String(i++).padStart(5, "0") + ".jpg";
          await p.screenshot({ path: root + "/" + file, quality: 88 });
          fs.appendFileSync(root + "/times.txt", file + " " + time + "\n");
          await p.waitForTimeout(100);
        }
      }
      await record(25400);
      assert(await btn("Engine 3").isEnabled());
      await btn("Engine 3").click();
      await p.locator(".qpair").scrollIntoViewIfNeeded();
      await record(30600);
      await btn("Review all calls").click();
      await p.locator(".review").scrollIntoViewIfNeeded();
      await record(35200);
      await btn("Confirm match").first().click();
      await record(39300);
      await btn("Listening challenge").click();
    }
    for (const [answer, expected] of [
      ["Engine 3", "stays open"],
      ["Truck 4", "names Truck 4"],
      ["Impossible to determine", "ambiguous"],
    ]) {
      await btn("Read transcript").click();
      await btn(answer).click();
      assert((await p.locator(".qanswer h2").innerText()).includes(expected));
      await p.locator(".qpair button").last().click();
      await btn("Pause").waitFor();
      if (answer !== "Impossible to determine")
        await btn("Try another reply").click();
    }
    await btn("Review all calls").click();
    assert.equal(await btn("Confirm match").count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      "All three challenge outcomes, evidence playback, workspace and viewport checks passed.",
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
