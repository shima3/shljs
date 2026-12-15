#!/bin/bash
# ./save-judges.sh judgeK appNN...: save the answers of these judges (judges.tsv) as appNN.judgeK.md.
SUB=/Users/shima/.claude/projects/-Users-shima-Claude-ai-compare-runs-m1-review-d4zx-2/66f5f5e6-f93d-40f3-8c8c-80cb14c1bf5e/subagents
k=$1; shift
for a in "$@"; do
  id=$(awk -v a="$a" -v k="$k" '$1==a && $2==k {print $3}' judges.tsv)
  node extract.mjs "$SUB/agent-$id.jsonl" "$a.$k" > "$a.$k.calls.json"
  mv "$a.$k.review.md" "$a.$k.md"
  rm "$a.$k.transcript.jsonl"
  echo "$a $k: $(cut -c1-300 "$a.$k.calls.json")"
done
