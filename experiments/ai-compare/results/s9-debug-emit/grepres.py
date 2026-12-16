# grep in the tool results of a transcript: python3 grepres.py NAME REGEX
import json, re, sys
ids = []
for l in open(sys.argv[1] + ".transcript.jsonl"):
    d = json.loads(l); m = d.get("message") or {}; c = m.get("content")
    if d.get("type") == "assistant" and m["id"] not in ids: ids.append(m["id"])
    if d.get("type") == "user" and isinstance(c, list):
        for b in c:
            if b.get("type") == "tool_result":
                t = b["content"] if isinstance(b["content"], str) else "".join(x.get("text", "") for x in b["content"])
                for x in t.split("\n"):
                    if re.search(sys.argv[2], x): print(f"R{len(ids)}: {x[:220]}")
