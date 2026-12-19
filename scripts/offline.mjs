import { readFileSync, writeFileSync } from "node:fs";
import { extname } from "node:path";
const read = (path) => readFileSync(path, "utf8");
const media = (path) => {
  const ext = extname(path).slice(1);
  const type =
    ext === "svg"
      ? "image/svg+xml"
      : ext === "wav"
        ? "audio/wav"
        : "font/" + ext;
  return (
    "data:" + type + ";base64," + readFileSync("dist" + path).toString("base64")
  );
};
const voices = JSON.parse(read("src/drill.json"))
  .map(
    ({ id }) =>
      '<script type="application/octet-stream" id="voice-' +
      id +
      '">' +
      media("/voices/" + id + ".wav") +
      "</script>",
  )
  .join("\n");
const notices = [
  "react",
  "react-dom",
  "scheduler",
  "@fontsource-variable/inter",
  "@fontsource/ibm-plex-mono",
  "lucide-react",
]
  .map((dep) => dep + "\n" + read("node_modules/" + dep + "/LICENSE"))
  .join("\n\n");
const page = read("dist/index.html")
  .replace(
    /<script [^>]*src="(\/assets\/[^"]+\.js)"[^>]*><\/script>/,
    (_, file) =>
      '<script type="module">' +
      read("dist" + file).replace(/<\/script/gi, "<\\/script") +
      "</script>",
  )
  .replace(
    /<link [^>]*href="(\/assets\/[^"]+\.css)"[^>]*>/,
    (_, file) =>
      "<style>" +
      read("dist" + file).replace(
        /url\(["']?(\/assets\/[^"')]+)["']?\)/g,
        (_, path) => "url(" + media(path) + ")",
      ) +
      "</style>",
  )
  .replaceAll("/mark.svg", () => media("/mark.svg"))
  .replace(
    /<\/body>(?=\s*<\/html>\s*$)/,
    () =>
      voices +
      '<script type="text/plain" id="licenses">' +
      notices +
      "</script></body>",
  );
if (
  !page.includes("data:audio/wav") ||
  !page.includes("data:font/woff2") ||
  page.includes('src="/assets/')
)
  throw new Error("Bundle needs updated resource paths");
writeFileSync("dist/Overhear.html", page);
