# The conditions of a session beside D4-shljs-5's: python3 cond.py NAME
import json, sys
def c(n):
    for l in open(n + ".transcript.jsonl"):
        d = json.loads(l)
        if d.get("type") == "assistant":
            u = d["message"]["usage"]
            return dict(first_context=u["input_tokens"] + u["cache_creation_input_tokens"] + u["cache_read_input_tokens"], cache_read=u["cache_read_input_tokens"], effort=d.get("effort"), version=d.get("version"), model=d["message"]["model"])
for n in ("D4-shljs-5", sys.argv[1]): print(n, c(n))
