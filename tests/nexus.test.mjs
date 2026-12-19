import test from "node:test";
import assert from "node:assert/strict";
import { safeBindings, cleanEnv, parseDraft } from "../server/nexus.mjs";
test("CLI rejects provider fallbacks and an unavailable status", () => {
  const state = {
    providerKeys: {
      outcome: "ok",
      openai: { state: "not-connected" },
      anthropic: { state: "not-connected" },
    },
    keysSent: { openai: false, anthropic: false },
  };
  assert(safeBindings(state));
  assert(!safeBindings({}));
  state.providerKeys.openai.state = "connected";
  assert(!safeBindings(state));
  state.providerKeys.openai.state = "not-connected";
  state.keysSent.anthropic = true;
  assert(!safeBindings(state));
});
test("no shell API credentials or provider overrides propagate", () => {
  const env = cleanEnv({
    OPENAI_API_KEY: "fake",
    CODEX_API_KEY: "fake",
    FIREWORKS_API_KEY: "fake",
    OPENAI_BASE_URL: "fake",
    NODE_OPTIONS: "fake",
    PATH: "ok",
  });
  assert(!Object.values(env).includes("fake"));
  assert.equal(env.PATH, "ok");
});
test("reject invented links and avoid equating missing replies with missing audio", () => {
  const p = {
    events: [{ id: "call" }],
    warnings: [],
    calls: [{ id: "call", status: "open", candidates: [] }],
  };
  const r = {
    items: [{ callId: "call", replyId: null, reason: "No candidate" }],
    draft: [{ text: "Coverage gap: open call", ids: ["call"] }],
  };
  assert.match(
    parseDraft(JSON.stringify(r), p).draft[0].text,
    /cannot establish/,
  );
  r.items[0].replyId = "other";
  assert.throws(() => parseDraft(JSON.stringify(r), p));
});
