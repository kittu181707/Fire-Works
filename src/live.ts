import { rate } from "./audio";
export type PartialClip = {
  text: string;
  done: boolean;
  start: number;
  end: number;
};
export async function preview(
  stream: MediaStream,
  update: (part: PartialClip) => void,
  fail: () => void,
  signal: AbortSignal,
) {
  const ctx = new AudioContext({ sampleRate: rate });
  let id = "",
    sequence = 0,
    queued = 0,
    ended = false;
  async function post(bytes: ArrayBuffer, closing = false) {
    const res = await fetch("/api/live", {
      method: "POST",
      signal: closing ? undefined : signal,
      headers: {
        "Content-Type": "application/octet-stream",
        ...(id ? { "X-Stream-Id": id, "X-Sequence": String(sequence++) } : {}),
      },
      body: bytes,
    });
    if (!res.ok) throw Error("No live decode");
    return res.json();
  }
  function stop() {
    if (ended) return;
    ended = true;
    void ctx.close();
    if (id) void post(new ArrayBuffer(0), true).catch(() => {});
  }
  signal.addEventListener("abort", stop, { once: true });
  try {
    await ctx.resume();
    await ctx.audioWorklet.addModule("/live.js");
    if (signal.aborted) return;
    id = (await post(new ArrayBuffer(0))).id;
    if (signal.aborted) return;
    const source = ctx.createMediaStreamSource(stream),
      node = new AudioWorkletNode(ctx, "radio-capture");
    let chain = Promise.resolve();
    node.port.onmessage = (e) => {
      if (ended) return;
      if (++queued > 14) {
        stop();
        fail();
        return;
      }
      chain = chain
        .then(async () => {
          if (ended) return;
          const part = await post(e.data.buffer);
          queued--;
          if (!ended) update(part);
        })
        .catch(() => {
          if (!ended) {
            stop();
            fail();
          }
        });
    };
    source.connect(node);
    node.connect(ctx.destination);
  } catch {
    stop();
    if (!signal.aborted) fail();
  }
}
