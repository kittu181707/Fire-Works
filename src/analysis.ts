import { flatIntervals } from "./coverage";
import { rate, type Mix, type Channel } from "./audio";
import { extract, type Segment } from "./extract";
export type Analysis = Mix & {
  title: string;
  count: number;
  seconds: number;
  warnings: string[];
  defaultTarget: string | null;
  original: Mix["events"];
};
export async function decodeFile(source: Blob) {
  if (source.size > 24 * 1024 * 1024)
    throw Error("Choose an audio file under 24 MB.");
  const decoder = new OfflineAudioContext(1, 1, rate);
  const sound = await decoder
    .decodeAudioData(await source.arrayBuffer())
    .catch(() => {
      throw Error(
        "This file could not be decoded. Try a WAV or MP3 recording.",
      );
    });
  if (sound.duration > 90 || sound.duration < 0.3)
    throw Error("Each recording must be between 0.3 and 90 seconds.");
  const mono = new AudioBuffer({ length: sound.length, sampleRate: rate });
  const pcm = mono.getChannelData(0);
  for (let c = 0; c < sound.numberOfChannels; c++) {
    const input = sound.getChannelData(c);
    for (let i = 0; i < pcm.length; i++)
      pcm[i] += input[i] / sound.numberOfChannels;
  }
  return mono;
}
export async function analyze(
  buffers: AudioBuffer[],
  title: string,
  defaultTarget: string | null,
  signal: AbortSignal,
  progress: (label: string) => void,
  offsetB = 0,
): Promise<Analysis> {
  const start = performance.now();
  if (!Number.isFinite(offsetB) || Math.abs(offsetB) > 90)
    throw Error("Use a channel offset between -90 and 90 seconds.");
  const offsets = [Math.max(0, -offsetB), Math.max(0, offsetB)].map((t) =>
    Math.round(t * rate),
  );
  const size = Math.max(...buffers.map((b, i) => b.length + offsets[i]));
  const warnings: string[] = [];
  const tracks = {
    A: new AudioBuffer({ length: size, sampleRate: rate }),
    B: new AudioBuffer({ length: size, sampleRate: rate }),
  };
  let completed = 0;
  const results = await Promise.all(
    buffers.map(async (buffer, i) => {
      const ch: Channel = i === 0 ? "A" : "B";
      const pcm = buffer.getChannelData(0);
      const shift = offsets[i] / rate;
      tracks[ch].getChannelData(0).set(pcm, offsets[i]);
      for (const gap of flatIntervals(pcm, rate, shift))
        warnings.push(
          "Channel " +
            ch +
            " · " +
            gap.start.toFixed(1) +
            "–" +
            gap.end.toFixed(1) +
            " s of digital silence. Verify coverage against the source.",
        );
      if (shift)
        warnings.push(
          "Channel " +
            ch +
            " starts at " +
            shift.toFixed(2) +
            " s. Earlier audio is missing.",
        );
      if (buffer.length + offsets[i] < size)
        warnings.push(
          `Channel ${ch} ends at ${(buffer.duration + shift).toFixed(1)} s. Later audio is missing.`,
        );
      try {
        const response = await fetch("/api/transcribe", {
          method: "POST",
          body: pcm.slice().buffer,
          headers: { "Content-Type": "application/octet-stream" },
          signal,
        });
        if (!response.headers.get("content-type")?.includes("application/json"))
          throw Error(
            "Open the local Overhear server to transcribe recordings.",
          );
        const payload = await response.json();
        if (!response.ok)
          throw Error(payload.error || "No transcript returned.");
        const parts: Segment[] = payload;
        if (!parts.length)
          warnings.push(
            `Channel ${ch} had no detectable speech. Check the recording.`,
          );
        progress(`Processed ${++completed} of ${buffers.length} channels`);
        return parts.map((part, index) =>
          extract(
            {
              ...part,
              start: part.start + shift,
              end: Math.min(buffer.duration, part.end) + shift,
            },
            ch,
            index,
            defaultTarget,
          ),
        );
      } catch (error) {
        if (signal.aborted || buffers.length === 1) throw error;
        warnings.push(
          "Channel " +
            ch +
            " unprocessed from " +
            shift.toFixed(1) +
            " to " +
            (buffer.duration + shift).toFixed(1) +
            " s. Coverage incomplete. " +
            (error instanceof Error ? error.message : "Decode failed."),
        );
        return [];
      }
    }),
  );
  const events = results.flat().sort((a, b) => a.start - b.start);
  if (!events.length)
    throw Error(
      warnings.join(" ") ||
        "No speech detected. Check the volume or try a different recording.",
    );
  for (const event of events)
    if (!event.text)
      warnings.push(
        `Untranscribed audio on ${event.channel} at ${event.start.toFixed(1)} s.`,
      );
  return {
    title,
    tracks,
    events,
    original: events,
    count: buffers.length,
    seconds: (performance.now() - start) / 1000,
    warnings,
    defaultTarget,
  };
}
