import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import protobuf from "protobufjs";
const base =
  "https://huggingface.co/csukuangfj/sherpa-onnx-streaming-zipformer-en-2023-06-26/resolve/672fbf1b30579d6585301139bb363f42a0ad4a24/";
const suffix = "-epoch-99-avg-1-chunk-16-left-64.int8.onnx";
const files = {
  ["encoder" + suffix]:
    "0D072FD4EF956294BA9DB9E9A71A541AC70659095EC4934C8453D8B2FE740187",
  ["decoder" + suffix]:
    "98DA299F471E38BB4E1A8DF579B8CC9122D6039576A77E357B3C60F17DD83B02",
  ["joiner" + suffix]:
    "D944208D660D67C8D72CD2ACAEAC971FA5CEB8C80E76C1968148846FEDD6E297",
  "tokens.txt":
    "49E3C2646595FD907228B3C6787069658F67B17377C60AEB8619C4551B2316FB",
  "bpe.model":
    "C53433DE083C4A6AD12D034550EF22DE68CEC62C4F58932A7B6B8B2F1E743FA5",
};
mkdirSync(".models", { recursive: true });
for (const [file, digest] of Object.entries(files)) {
  const path = ".models/" + file;
  const valid = (bytes) =>
    createHash("sha256").update(bytes).digest("hex").toUpperCase() === digest;
  if (existsSync(path) && valid(readFileSync(path))) continue;
  console.log("Fetching", file);
  const response = await fetch(base + file, {
    signal: AbortSignal.timeout(180000),
  });
  if (!response.ok) throw Error(`Could not fetch ${file} (${response.status})`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!valid(bytes)) throw Error("Checksum mismatch for " + file);
  writeFileSync(path, bytes);
}
// Sherpa expects the SentencePiece vocabulary as text when boosting radio terms.
const schema = protobuf
  .parse(
    `syntax="proto2";
message Piece {optional string piece=1; optional float score=2;}
message Model {repeated Piece pieces=1;}`,
  )
  .root.lookupType("Model");
const { pieces } = schema.decode(readFileSync(".models/bpe.model"));
writeFileSync(
  ".models/bpe.vocab",
  pieces.map(({ piece, score }) => `${piece} ${score}`).join("\n") + "\n",
);
console.log("English Zipformer is ready.");
