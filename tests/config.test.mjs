import { liveConfig } from "../scripts/live-config.mjs";
import test from "node:test";
import assert from "node:assert/strict";
test("live launcher ignores generic credentials and needs both dedicated keys", () => {
  assert.throws(
    () => liveConfig({ OPENAI_API_KEY: "demo", FIREWORKS_API_KEY: "demo" }),
    /separate platform keys/,
  );
  assert.throws(
    () => liveConfig({ OVERHEAR_OPENAI_API_KEY: "demo" }),
    /separate platform keys/,
  );
  assert.equal(
    liveConfig({
      OVERHEAR_OPENAI_API_KEY: "mock",
      OVERHEAR_FIREWORKS_API_KEY: "mock",
    }).OVERHEAR_ENABLE_AI,
    "1",
  );
});
