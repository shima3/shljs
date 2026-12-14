#!/bin/bash
# ./extract-batch.sh appNN...: extract the reviews of these apps (agents.tsv).
SUB=$(./sub.sh)
for a in "$@"; do
  id=$(awk -v a="$a" '$1==a{print $2}' agents.tsv)
  node extract.mjs "$SUB/agent-$id.jsonl" "$a" > "$a.calls.json"
  echo "$a: $(cut -c1-600 "$a.calls.json")"
done
