"""Read only billing-related fields. Never return credentials to the app."""
import hashlib
import json
import sys
import tomllib
from pathlib import Path
from datetime import datetime, timezone

home = Path.home()
profile = home / ".codex-nexus"
nexus = home / ".nexus"

def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))

def check():
    config = tomllib.loads((profile / "config.toml").read_text(encoding="utf-8-sig"))
    auth = read(profile / "auth.json")
    settings = read(nexus / "config.json")
    issued = read(nexus / "minted-key.json")
    provider = config["model_providers"]["fireworks-ai"]
    headers = provider["http_headers"]
    digest = hashlib.sha256(headers["x-fireworks-api-key"].encode()).hexdigest()
    return (
        settings["accountType"] == "nexus"
        and not settings.get("openaiApiKey")
        and not settings.get("anthropicApiKey")
        and digest == issued["keyFingerprint"]
        and datetime.fromisoformat(issued["expiresAt"]) > datetime.now(timezone.utc)
        and auth["auth_mode"] == "chatgpt"
        and not auth.get("OPENAI_API_KEY")
        and bool(auth.get("tokens"))
        and config["model_provider"] == "fireworks-ai"
        and config["model"] == "nexus/auto"
        and not ({"mcp_servers","hooks","profile","profiles","notify"} & config.keys())
        and provider["requires_openai_auth"] is True
        and provider["base_url"] == "https://api.fireworks.ai/inference/v1"
        and set(provider) <= {"name","base_url","wire_api","requires_openai_auth","http_headers"}
        and set(headers) <= {"X-Title","HTTP-Referer","x-fireworks-api-key"}
    )

try:
    sys.exit(0 if check() else 1)
except Exception:
    sys.exit(1)
