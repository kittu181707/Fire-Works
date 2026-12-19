import { transcribe } from "./transcribe.mjs";
import { buffer } from "node:stream/consumers";
const bytes = await buffer(process.stdin);
const samples = new Float32Array(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
);
if (!samples.every((x) => Number.isFinite(x) && Math.abs(x) <= 2))
  throw Error("Invalid PCM");
process.stdout.write(JSON.stringify(transcribe(samples)));
