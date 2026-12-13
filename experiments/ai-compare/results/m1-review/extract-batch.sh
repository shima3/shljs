#!/bin/bash
# ./extract-batch.sh appNN...: extract the reviews of these apps (agents.tsv).
SUB=/Users/shima/.claude/projects/-Users-shima-ai-compare-runs-m1-review/e50b1daa-15c3-4817-b7c1-ed9894a060d6/subagents
for a in "$@"; do
  id=$(awk -v a="$a" '$1==a{print $2}' agents.tsv)
  node extract.mjs "$SUB/agent-$id.jsonl" "$a" > "$a.calls.json"
  echo "$a: $(cat "$a.calls.json" | cut -c1-600)"
done
