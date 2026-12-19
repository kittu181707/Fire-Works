import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

export function liveConfig(
  file = existsSync(".env.local")
    ? parseEnv(readFileSync(".env.local", "utf8"))
    : {},
) {
  const value = (k) => file[k]?.trim();
  if (!value("OVERHEAR_FIREWORKS_API_KEY") || !value("OVERHEAR_OPENAI_API_KEY"))
    throw Error(
      "Live review requires separate platform keys. See .env.example. No inference requested. For local review, open Start Overhear.cmd.",
    );
  return {
    FIREWORKS_API_KEY: value("OVERHEAR_FIREWORKS_API_KEY"),
    OPENAI_API_KEY: value("OVERHEAR_OPENAI_API_KEY"),
    OVERHEAR_ENABLE_AI: "1",
    OVERHEAR_OPEN_MODEL:
      value("OVERHEAR_OPEN_MODEL") || "accounts/fireworks/models/gpt-oss-120b",
    OVERHEAR_CLOSED_MODEL: value("OVERHEAR_CLOSED_MODEL") || "gpt-4.1-mini",
  };
}
