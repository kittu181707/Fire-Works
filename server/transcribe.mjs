import sherpa from "sherpa-onnx-node";
const file = (name) =>
  ".models/" + name + "-epoch-99-avg-1-chunk-16-left-64.int8.onnx";
const sampleRate = 22050;
let engine;
export function recognizer() {
  return (engine ??= new sherpa.OnlineRecognizer({
    featConfig: { sampleRate: 16000, featureDim: 80 },
    modelConfig: {
      modelingUnit: "bpe",
      bpeVocab: ".models/bpe.vocab",
      tokens: ".models/tokens.txt",
      transducer: {
        encoder: file("encoder"),
        decoder: file("decoder"),
        joiner: file("joiner"),
      },
      numThreads: 2,
      provider: "cpu",
      debug: 0,
    },
    decodingMethod: "modified_beam_search",
    hotwordsFile: "server/radio.txt",
    hotwordsScore: 1.8,
    maxActivePaths: 10,
    enableEndpoint: 0,
  }));
}
// Segment by gaps in actual channel audio. No event metadata enters the decoder.
export function spans(samples) {
  const hop = 441,
    rms = [];
  for (let i = 0; i < samples.length; i += hop) {
    let sum = 0;
    for (let j = i; j < Math.min(i + hop, samples.length); j++)
      sum += samples[j] ** 2;
    rms.push(Math.sqrt(sum / hop));
  }
  const floor =
    rms.toSorted((a, b) => a - b)[Math.floor(rms.length * 0.1)] ?? 0;
  const threshold = Math.min(0.025, Math.max(0.0015, floor * 2.8));
  const spans = [];
  let first = -1,
    last = -1;
  function flush() {
    if (first >= 0 && last - first >= 3)
      spans.push([
        Math.max(0, (first - 6) * hop),
        Math.min(samples.length, (last + 8) * hop),
      ]);
    first = last = -1;
  }
  for (let i = 0; i < rms.length; i++) {
    if (rms[i] > threshold) {
      if (first === -1) first = i;
      last = i;
    }
    if (first >= 0 && (i - last >= 47 || i - first >= 750)) flush();
  }
  flush();
  return spans;
}
export function transcribe(samples) {
  const intervals = spans(samples);
  return intervals.map(([a, b]) => {
    const r = recognizer(),
      s = r.createStream();
    s.acceptWaveform({ samples: samples.slice(a, b), sampleRate });
    s.acceptWaveform({
      samples: new Float32Array(sampleRate * 0.64),
      sampleRate,
    });
    s.inputFinished();
    while (r.isReady(s)) r.decode(s);
    const text = r.getResult(s).text.trim().toLowerCase();
    return { start: a / sampleRate, end: b / sampleRate, text };
  });
}
