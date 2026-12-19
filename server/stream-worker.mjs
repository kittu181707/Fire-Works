import { recognizer } from "./transcribe.mjs";
const engine = recognizer();
let stream = engine.createStream(),
  silent = 0,
  started = 0,
  total = 0;
process.on("message", (data) => {
  const samples = new Float32Array(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.length),
  );
  if (!samples.every((x) => Number.isFinite(x) && Math.abs(x) <= 2))
    process.exit(1);
  stream.acceptWaveform({ samples, sampleRate: 22050 });
  total += samples.length / 22050;
  silent = samples.some((x) => Math.abs(x) > 0.02)
    ? 0
    : silent + samples.length / 22050;
  while (engine.isReady(stream)) engine.decode(stream);
  const done = silent >= 1 || total - started >= 14;
  if (done) {
    stream.acceptWaveform({
      samples: new Float32Array(14112),
      sampleRate: 22050,
    });
    stream.inputFinished();
    while (engine.isReady(stream)) engine.decode(stream);
  }
  const text = engine.getResult(stream).text.trim().toLowerCase();
  process.send({ text, done, start: started, end: total });
  if (done) {
    started = total;
    stream = engine.createStream();
    silent = 0;
  }
});
