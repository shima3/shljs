#!/bin/bash
# After a debugging session: ./finish.sh NAME AGENTID  (NAME like D2-n-1)
# Saves the subagent's transcript, runs check-debug.sh on the folder, and
# prints the counts of the transcript.
set -u
cd /Users/shima/Claude/ai-compare-runs/m1-d9b
name=$1 id=$2
bug=${name%%-*}
t=$(find ~/.claude/projects/-Users-shima-Claude-ai-compare-runs-m1-d9b -name "agent-$id.jsonl" | head -1)
[ -n "$t" ] || { echo "no transcript agent-$id.jsonl"; exit 1; }
cp "$t" "$name.transcript.jsonl"
/Users/shima/Claude/ai-compare-runs/shljs-9bfff6c/experiments/ai-compare/check-debug.sh "$bug" "$name" > "$name.check.txt" 2>&1
tail -3 "$name.check.txt"
f=server.js; case $name in *-shljs-*) f=server.shljs ;; esac
grep -n child_process "$name/$f" | head -3
python3 - "$name.transcript.jsonl" <<'PY'
import json, sys
ids, tools, out, inp, cc, cr, first, last = {}, 0, 0, 0, 0, 0, None, None
for l in open(sys.argv[1]):
    d = json.loads(l)
    ts = d.get("timestamp"); first = first or ts; last = ts or last
    if d.get("type") != "assistant": continue
    m = d["message"]; u = m.get("usage") or {}
    ids[m["id"]] = u
    tools += sum(1 for b in m.get("content") or [] if b.get("type") == "tool_use")
for u in ids.values():
    out += u.get("output_tokens", 0); inp += u.get("input_tokens", 0)
    cc += u.get("cache_creation_input_tokens", 0); cr += u.get("cache_read_input_tokens", 0)
print(f"responses {len(ids)}, tool calls {tools}, output {out}, input {inp}, cache creation {cc}, cache read {cr}, {first} to {last}")
PY
