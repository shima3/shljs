# Prints a transcript by response: python3 resp.py NAME [maxchars]
import json, sys
n = int(sys.argv[2]) if len(sys.argv) > 2 else 1500
ids = []
for l in open(sys.argv[1] + ".transcript.jsonl"):
    d = json.loads(l); m = d.get("message") or {}; c = m.get("content")
    if d.get("type") == "assistant":
        if m["id"] not in ids: ids.append(m["id"])
        for b in c:
            if b["type"] == "text": print(f"R{len(ids)} TEXT {b['text'][:n]}")
            if b["type"] == "tool_use": print(f"R{len(ids)} CALL {b['name']} {json.dumps(b['input'], ensure_ascii=False)[:2*n]}".replace("\\n", "\n"))
    elif d.get("type") == "user" and isinstance(c, list):
        for b in c:
            if b.get("type") == "tool_result":
                t = b["content"] if isinstance(b["content"], str) else "".join(x.get("text", "") for x in b["content"])
                print(f"   RESULT{' ERROR' if b.get('is_error') else ''} ({len(t)} chars) {t[:n//2]}")
