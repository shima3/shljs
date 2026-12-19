#!/bin/bash
# ./reviewdone.sh APP AGENTID TOKENS TOOLUSES MS: after a review, saves its
# transcript, APP.review.md and APP.calls.json, puts the review in the
# judge's folder, and adds a line to agents.tsv.
set -eu
cd "$(dirname "$0")"
t=$(find ~/.claude/projects -name "agent-$2.jsonl" | head -1)
[ -n "$t" ] || { echo "no transcript agent-$2.jsonl"; exit 1; }
node extract.mjs "$t" "$1" | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d["responses"], d["calls"], d["byName"], d["usage"]); print("other:", d["other"])'
python3 - "$1.transcript.jsonl" > "$1.calls.json" <<'PY'
import json, sys
calls = []
for l in open(sys.argv[1]):
    d = json.loads(l)
    if d.get("type") != "assistant": continue
    for b in d["message"].get("content") or []:
        if b.get("type") == "tool_use":
            calls.append({"name": b["name"], "input": "(the review)" if b["name"] == "SubagentHandback" else b["input"]})
print(json.dumps(calls, indent=1, ensure_ascii=False))
PY
cp "$1.review.md" "/home/shima/ai-compare-runs/s5-d10-12-r4/judge/$1/REVIEW.md"
printf '%s\treview\t%s\t%s\t%s\t%s\n' "$1" "$2" "$3" "$4" "$5" >> agents.tsv
