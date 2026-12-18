import json, sys
# Lists the tool calls of a transcript: response number, tool, short input.
seen, n = {}, 0
for l in open(sys.argv[1]):
    d = json.loads(l)
    if d.get("type") != "assistant": continue
    m = d["message"]
    if m["id"] not in seen: n += 1; seen[m["id"]] = n
    for b in m.get("content") or []:
        if b.get("type") == "tool_use":
            i = b["input"]
            s = i.get("command") or i.get("file_path") or json.dumps(i)
            extra = ""
            if "offset" in i or "limit" in i: extra = f" [offset {i.get('offset')} limit {i.get('limit')}]"
            print(f"R{seen[m['id']]} {b['name']}: {s[:300]!r}{extra}")
models = set()
for l in open(sys.argv[1]):
    d = json.loads(l)
    if d.get("type") == "assistant": models.add(d["message"].get("model"))
print("models:", models)
