#!/bin/bash
# ./extract-batch.sh appNN...: extract the reviews of these apps (agents.tsv).
SUB=/Users/shima/.claude/projects/-Users-shima-Claude-ai-compare-runs-m1-review-d4zx-2/66f5f5e6-f93d-40f3-8c8c-80cb14c1bf5e/subagents
for a in "$@"; do
  id=$(awk -v a="$a" '$1==a{print $2}' agents.tsv)
  node extract.mjs "$SUB/agent-$id.jsonl" "$a" > "$a.calls.json"
  echo "$a: $(cut -c1-600 "$a.calls.json")"
done
