import rows from "./drill.json";
import type { Event } from "./review";
export const length = 25;
export type Channel = "A" | "B";
export type Branch = "line" | "truck" | "bare";
export const choices = { line: "Engine 3", truck: "Truck 4", bare: "Unclear" };
export const rate = 22050;
type Clip = Event & { branch?: Branch; samples: Float32Array };
export async function loadClips(): Promise<Clip[]> {
  const decoder = new OfflineAudioContext(1, 1, rate);
  return Promise.all(
    rows.map(async (row) => {
      const embedded = document.getElementById("voice-" + row.id)?.textContent;
      const res = await fetch(embedded || "/voices/" + row.id + ".wav");
      if (!res.ok) throw new Error("Missing training audio");
      const sound = await decoder.decodeAudioData(await res.arrayBuffer());
      const pcm = sound.getChannelData(0);
      let end = pcm.length;
      while (end > 1 && Math.abs(pcm[end - 1]) < 0.003) end--;
      const samples = pcm.slice(
        0,
        Math.min(pcm.length, end + Math.floor(rate * 0.12)),
      );
      // Band-limit the locally synthesized voices and apply soft radio compression.
      let low = 0,
        high = 0;
      for (let i = 0; i < samples.length; i++) {
        low += 0.075 * (samples[i] - low);
        high += 0.58 * (samples[i] - low - high);
        samples[i] = Math.tanh(5 * high) * 0.57;
      }
      return {
        ...row,
        end: row.start + samples.length / rate,
        samples,
      } as Clip;
    }),
  );
}
export function mix(clips: Clip[], branch: Branch) {
  const selected = clips.filter((c) => !c.branch || c.branch === branch);
  const tracks = {
    A: new AudioBuffer({ sampleRate: rate, length: rate * length }),
    B: new AudioBuffer({ sampleRate: rate, length: rate * length }),
  };
  const events: Event[] = selected.map(({ samples, branch: _, ...event }) => {
    const next = selected.find(
      (c) => c.channel === event.channel && c.start > event.start,
    );
    if (event.end > (next?.start ?? length))
      throw new Error(
        "Speech overlaps on one channel. Increase the speech rate in scripts/fixtures.mjs.",
      );
    tracks[event.channel]
      .getChannelData(0)
      .set(samples, Math.round(event.start * rate));
    return event;
  });
  return { tracks, events };
}
export function waveform(track: AudioBuffer) {
  const samples = track.getChannelData(0),
    bars = 400;
  let path = "";
  for (let i = 0; i < bars; i++) {
    const first = Math.floor((i * samples.length) / bars),
      last = Math.floor(((i + 1) * samples.length) / bars);
    let energy = 0;
    for (let j = first; j < last; j++) energy += samples[j] ** 2;
    const h = Math.max(
      0.65,
      Math.min(24, Math.sqrt(energy / (last - first)) * 62),
    );
    path += "M" + (i * 3 + 1) + " " + (25 - h) + "v" + 2 * h;
  }
  return path;
}
export type Mix = ReturnType<typeof mix>;
export class Transport {
  ctx = new AudioContext();
  sources: AudioBufferSourceNode[] = [];
  volume = { A: this.ctx.createGain(), B: this.ctx.createGain() };
  offset = 0;
  since = 0;
  speed = 1;
  stopAt = length;
  constructor() {
    this.volume.A.connect(this.ctx.destination);
    this.volume.B.connect(this.ctx.destination);
  }
  play(
    data: Mix,
    at: number,
    speed: number,
    audible: Record<Channel, boolean>,
    until = data.tracks.A.duration,
  ) {
    this.halt();
    void this.ctx.resume();
    this.since = this.ctx.currentTime + 0.025;
    this.offset = at;
    this.stopAt = until;
    this.speed = speed;
    for (const ch of ["A", "B"] as const) {
      const source = this.ctx.createBufferSource();
      source.buffer = data.tracks[ch];
      source.playbackRate.value = speed;
      this.volume[ch].gain.value = audible[ch] ? 0.85 : 0;
      source.connect(this.volume[ch]);
      source.start(this.since, at);
      source.stop(this.since + (until - at) / speed);
      this.sources.push(source);
    }
  }
  time() {
    return Math.min(
      this.stopAt,
      this.offset + Math.max(0, this.ctx.currentTime - this.since) * this.speed,
    );
  }
  halt() {
    this.sources.forEach((s) => {
      s.stop();
      s.disconnect();
    });
    this.sources = [];
  }
}
