#!/bin/bash
# After the debugging session: ./finish.sh NAME AGENTID  (NAME like D10-n-1)
# Saves the subagent's transcript, runs check-debug.sh on the folder, and
# prints the counts of the transcript. Run from this folder's worktree.
set -u
here=$(cd "$(dirname "$0")" && pwd)
runs=/home/shima/ai-compare-runs/s5-d10-12-r4
name=$1 id=$2
bug=${name%%-*}
t=$(find ~/.claude/projects -name "agent-$id.jsonl" | head -1)
[ -n "$t" ] || { echo "no transcript agent-$id.jsonl"; exit 1; }
cp "$t" "$here/$name.transcript.jsonl"
cd "$runs"
"$here/../../check-debug.sh" "$bug" "$name" > "$here/$name.check.txt" 2>&1
tail -3 "$here/$name.check.txt"
python3 - "$here/$name.transcript.jsonl" <<'PY'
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
lu = list(ids.values())[-1] if ids else {}
print(f"responses {len(ids)}, tool calls {tools}, output {out}, input {inp}, cache creation {cc}, cache read {cr}, {first} to {last}")
print("last response:", lu.get("input_tokens"), lu.get("cache_creation_input_tokens"), lu.get("cache_read_input_tokens"), lu.get("output_tokens"))
PY
