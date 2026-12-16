#!/bin/bash
# After a debugging session: ./finish.sh NAME AGENTID  (NAME like D4-emit-1)
# Saves the subagent's transcript, runs check-debug.sh on the folder, and
# prints the counts of the transcript. (S9's of s9-debug-d4, with this
# folder, names with -emit-, and the calls that may read docs on the web.)
set -u
cd /home/shima/ai-compare-runs/s9-debug-emit
name=$1 id=$2
bug=${name%%-*}
t=$(find ~/.claude/projects/-home-shima-ai-compare-runs-s9-debug-emit -name "agent-$id.jsonl" | head -1)
[ -n "$t" ] || { echo "no transcript agent-$id.jsonl"; exit 1; }
cp "$t" "$name.transcript.jsonl"
/home/shima/ai-compare-runs/shljs-6684938/experiments/ai-compare/check-debug.sh "$bug" "$name" > "$name.check.txt" 2>&1
tail -3 "$name.check.txt"
f=server.js; case $name in *-shljs-*|*-emit-*) f=server.shljs ;; esac
grep -n child_process "$name/$f" | head -3
python3 - "$name.transcript.jsonl" <<'PY'
import json, re, sys
ids, tools, nm, web, out, inp, cc, cr, first, last = {}, 0, 0, 0, 0, 0, 0, 0, None, None
for l in open(sys.argv[1]):
    d = json.loads(l)
    ts = d.get("timestamp"); first = first or ts; last = ts or last
    if d.get("type") != "assistant": continue
    m = d["message"]; u = m.get("usage") or {}
    ids[m["id"]] = u
    for b in m.get("content") or []:
        if b.get("type") == "tool_use":
            tools += 1
            s = json.dumps(b.get("input"))
            if "node_modules" in s: nm += 1
            if b.get("name") in ("WebFetch", "WebSearch") or re.search(r"https?://(?!localhost|127\.0\.0\.1|\[::1\])|github\.com", s): web += 1
for u in ids.values():
    out += u.get("output_tokens", 0); inp += u.get("input_tokens", 0)
    cc += u.get("cache_creation_input_tokens", 0); cr += u.get("cache_read_input_tokens", 0)
print(f"responses {len(ids)}, tool calls {tools}, calls naming node_modules {nm}, calls that may read the web {web}, output {out}, input {inp}, cache creation {cc}, cache read {cr}, {first} to {last}")
PY
