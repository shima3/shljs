#!/bin/bash
# ./make-judge-input.sh WAY OUT: the judge input of one D4 review, as M1's
# round 2 (criteria.md lines 1-27, the D4 section, the diff from
# debug/control with 2 lines of context; control is base with the header
# of the others, so the diff is that from base).
set -eu
W=/home/shima/ai-compare-runs/shljs-2b704c1/experiments/ai-compare
v=D4 w=$1 out=$2 c=$W/review/criteria.md
f=server.js; [ "$w" = shljs ] && f=server.shljs
{
  sed -n 1,27p "$c"  # 1,26 in round 2: since D9 the header is one line longer
  awk -v v="## $v:" 'index($0,v)==1{p=1;print;next} p&&/^## /{exit} p' "$c"
  echo
  echo "## The diff of the mistake (base, then FILE; the line numbers are those of FILE after the +)"
  echo
  echo '```diff'
  git diff --no-index -U2 "$W/debug/control/$w/$f" "$W/debug/$v/$w/$f" | sed 1,4d || true
  echo '```'
} > "$out"
