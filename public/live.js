class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.chunk = new Float32Array(Math.round(sampleRate / 2));
    this.n = 0;
  }
  process(inputs) {
    const input = inputs[0]?.[0];
    if (input)
      for (const value of input) {
        this.chunk[this.n++] = value;
        if (this.n === this.chunk.length) {
          this.port.postMessage(this.chunk);
          this.n = 0;
        }
      }
    return true;
  }
}
registerProcessor("radio-capture", Capture);
