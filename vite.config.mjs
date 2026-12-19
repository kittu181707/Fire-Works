import { install } from "./server/api.mjs";
export default {
  plugins: [
    {
      name: "local-transcription",
      configureServer: install,
      configurePreviewServer: install,
    },
  ],
};
