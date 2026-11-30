"""Cuts secret values out of text that gets logged or published (status.json files are public).

Shared by the finance and sports pipelines; it has no other imports so either can use it without loading the other's state."""
import re

# Query parameters that carry a secret (FRED's api_key, The Odds API's apiKey, tokens). Their values are cut out of
# every error and log line, because those lines end up in data/*/status.json, which is public.
_SECRET_PARAM = re.compile(r"([?&;](?:api[_-]?key|apikey|key|token|access[_-]?token|auth|secret|client[_-]?secret|password)=)[^&\s\"'#)]*", re.I)
_SECRET_JSON = re.compile(r"(['\"](?:api[_-]?key|apikey|token|access[_-]?token|secret|password)['\"]\s*:\s*['\"])[^'\"]*", re.I)


def redact(text):
    """Remove secret values (api_key=..., token=..., 'apiKey': '...') from a string that will be logged or published."""
    if text is None:
        return None
    t = _SECRET_PARAM.sub(r"\1REDACTED", str(text))
    return _SECRET_JSON.sub(r"\1REDACTED", t)


def redact_obj(obj):
    """redact() applied to every string inside a JSON-like structure (a last pass before a status file is written)."""
    if isinstance(obj, dict):
        return {k: redact_obj(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [redact_obj(v) for v in obj]
    if isinstance(obj, str):
        return redact(obj)
    return obj
