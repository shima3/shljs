#!/usr/bin/env python3
"""Counts one session's transcript by part (README.md, "One session").

    python3 count.py NAME.transcript.jsonl

A part runs from the user message that holds "This is part K of N" to the
next one. For each part: responses (distinct API messages), tool uses,
output tokens, input not from the cache (input_tokens and
cache_creation_input_tokens, also apart), input read from the cache, the
time from the part's prompt to its last response, runs of the shown tests
(Bash commands with "node --test ... tests/shown") and how many of them failed
(a "fail N" with N > 0, a test marked as failed, or no summary in the result), tool results marked as errors, and compaction.
"""
import json, re, sys
from datetime import datetime

def ts(s):
    return datetime.fromisoformat(s.replace("Z", "+00:00"))

lines = [json.loads(l) for l in open(sys.argv[1]) if l.strip()]
parts, cur = [], None
for d in lines:
    m = d.get("message") or {}
    c = m.get("content")
    text = c if isinstance(c, str) else " ".join(
        b.get("text", "") for b in (c or []) if isinstance(b, dict) and b.get("type") == "text")
    if d.get("type") == "user" and (k := re.search(r"This is part (\d) of (\d)", text or "")):
        cur = {"part": int(k.group(1)), "start": d["timestamp"], "end": d["timestamp"],
               "msgs": {}, "tools": 0, "tests": {}, "fails": 0, "errors": 0, "compact": 0}
        parts.append(cur)
        continue
    if cur is None:
        continue
    if d.get("type") == "system" and d.get("subtype") == "compact_boundary" or d.get("isCompactSummary"):
        cur["compact"] += 1
    if d.get("type") == "assistant":
        cur["msgs"][m.get("id") or d["uuid"]] = m.get("usage") or {}
        cur["end"] = d["timestamp"]
        for b in c or []:
            if b.get("type") == "tool_use":
                cur["tools"] += 1
                cmd = (b.get("input") or {}).get("command", "")
                if re.search(r"node --test[^\n|;&]*tests/shown", cmd):
                    cur["tests"][b["id"]] = None
    if d.get("type") == "user" and isinstance(c, list):
        for b in c:
            if b.get("type") != "tool_result":
                continue
            if b.get("is_error"):
                cur["errors"] += 1
            if b.get("tool_use_id") in cur["tests"]:
                out = b.get("content")
                if isinstance(out, list):
                    out = " ".join(x.get("text", "") for x in out if isinstance(x, dict))
                f = re.findall(r"^(?:#|ℹ) fail (\d+)", out or "", re.M)
                # Failed: a count of failures, a test marked as failed, or
                # no summary at all (the app or the runner broke).
                failed = bool(f and int(f[-1]) > 0) or "\u2716" in (out or "") \
                    or bool(re.search(r"^not ok ", out or "", re.M)) or not f
                cur["tests"][b["tool_use_id"]] = failed

print("| part | responses | tool uses | output | input (not cache: in + creation) | cache read | time | test runs (failed) | tool errors | compacted |")
print("|---|---|---|---|---|---|---|---|---|---|")
for p in parts:
    u = p["msgs"].values()
    s = lambda k: sum(x.get(k, 0) or 0 for x in u)
    inp, cre = s("input_tokens"), s("cache_creation_input_tokens")
    secs = (ts(p["end"]) - ts(p["start"])).total_seconds()
    runs = len(p["tests"]); failed = sum(1 for v in p["tests"].values() if v)
    print(f"| {p['part']} | {len(p['msgs'])} | {p['tools']} | {s('output_tokens'):,} | "
          f"{inp + cre:,} ({inp:,} + {cre:,}) | {s('cache_read_input_tokens'):,} | "
          f"{int(secs // 60)}m{int(secs % 60):02d}s | {runs} ({failed}) | {p['errors']} | "
          f"{'yes' if p['compact'] else 'no'} |")
