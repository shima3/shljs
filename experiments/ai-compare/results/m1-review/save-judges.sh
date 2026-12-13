#!/bin/bash
# ./save-judges.sh judgeK appNN...: save the answers of these judges (judges.tsv) as appNN.judgeK.md.
SUB=/Users/shima/.claude/projects/-Users-shima-ai-compare-runs-m1-review/e50b1daa-15c3-4817-b7c1-ed9894a060d6/subagents
k=$1; shift
for a in "$@"; do
  id=$(awk -v a="$a" -v k="$k" '$1==a && $2==k {print $3}' judges.tsv)
  node extract.mjs "$SUB/agent-$id.jsonl" "$a.$k" > "$a.$k.calls.json"
  mv "$a.$k.review.md" "$a.$k.md"
  rm "$a.$k.transcript.jsonl"
  echo "$a $k: $(cut -c1-300 "$a.$k.calls.json")"
done
