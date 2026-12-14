#!/bin/bash
# ./extract-batch.sh appNN...: extract the reviews of these apps (agents.tsv).
SUB=/Users/shima/.claude/projects/-Users-shima-Claude-ai-compare-runs-m1-review-d4zx/4aba79b2-ca76-43b1-8aaa-7bec0bc6fd1c/subagents
for a in "$@"; do
  id=$(awk -v a="$a" '$1==a{print $2}' agents.tsv)
  node extract.mjs "$SUB/agent-$id.jsonl" "$a" > "$a.calls.json"
  echo "$a: $(cut -c1-600 "$a.calls.json")"
done
