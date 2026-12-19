#!/bin/bash
# ./savejudge.sh APP K AGENTID: the judge's answer (its hand-back) as APP.judgeK.md
cd "$(dirname "$0")"
t=$(find ~/.claude/projects -name "agent-$3.jsonl" | head -1)
s=$(mktemp -d)
node extract.mjs "$t" "$s/j" > /dev/null && mv "$s/j.review.md" "$1.judge$2.md"
rm -rf "$s"
printf '%s\tjudge%s\t%s\n' "$1" "$2" "$3" >> judges.tsv
