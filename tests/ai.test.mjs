import test from "node:test";
import assert from "node:assert/strict";
import { validate, requestStage } from "../server/ai.mjs";
const env = {
  OVERHEAR_ENABLE_AI: "1",
  FIREWORKS_API_KEY: "fake-fw",
  OPENAI_API_KEY: "fake-oa",
  OVERHEAR_OPEN_MODEL: "fake-open",
  OVERHEAR_CLOSED_MODEL: "fake-closed",
};
const packet = {
  events: [
    { id: "a", text: "Engine 3 requesting a line" },
    { id: "b", text: "Command copies Engine 3" },
    { id: "c", text: "Command copies Truck 4" },
  ],
  calls: [{ id: "a", status: "uncertain", candidates: ["b"] }],
};
const open = {
  items: [
    {
      id: "a",
      sender: "Engine 3",
      recipient: null,
      kind: "request",
      detail: "requesting a line",
    },
  ],
};
const closed = {
  items: [{ callId: "a", replyId: "b", reason: "Explicit recipient" }],
  draft: [{ text: "Check the line request.", ids: ["a", "b"] }],
};
test("simulated transports separate providers and preserve returned model and timing", async () => {
  for (const stage of ["open", "closed"]) {
    const isOpen = stage === "open";
    const result = await requestStage(stage, packet, env, async (url, opts) => {
      assert.equal(
        new URL(url).hostname,
        isOpen ? "api.fireworks.ai" : "api.openai.com",
      );
      assert.equal(
        opts.headers.Authorization,
        isOpen ? "Bearer fake-fw" : "Bearer fake-oa",
      );
      assert.equal(
        JSON.parse(opts.body).model,
        isOpen ? "fake-open" : "fake-closed",
      );
      return Response.json({
        model: "simulated",
        choices: [
          { message: { content: JSON.stringify(isOpen ? open : closed) } },
        ],
      });
    });
    assert.equal(result.model, "simulated");
    assert.ok(result.ms >= 0);
  }
});
test("reject forged speaker, unknown evidence and incompatible or human-reviewed replies", () => {
  assert.throws(() =>
    validate(
      "open",
      { items: [{ ...open.items[0], sender: "Engine 8" }] },
      packet,
    ),
  );
  assert.throws(() =>
    validate(
      "closed",
      { ...closed, draft: [{ text: "Text", ids: ["missing"] }] },
      packet,
    ),
  );
  assert.throws(() =>
    validate(
      "closed",
      { ...closed, items: [{ ...closed.items[0], replyId: "c" }] },
      packet,
    ),
  );
  assert.throws(() =>
    validate("closed", closed, {
      ...packet,
      calls: [{ ...packet.calls[0], status: "confirmed" }],
    }),
  );
});
test("disabled service sends nothing, provider errors do not leak credentials", async () => {
  let requests = 0;
  await assert.rejects(
    requestStage("open", packet, {}, async () => {
      requests++;
    }),
    /disabled/,
  );
  assert.equal(requests, 0);
  await assert.rejects(
    requestStage(
      "closed",
      packet,
      env,
      async () => new Response("secret", { status: 429 }),
    ),
    /Provider unavailable/,
  );
});
