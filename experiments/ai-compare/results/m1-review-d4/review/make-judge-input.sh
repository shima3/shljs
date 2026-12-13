#!/bin/bash
# ./make-judge-input.sh VERSION WAY OUT: the judge input of one review, as S5's and m1-review's
# (criteria.md lines 1-27, the version's section, the diff from debug/base, as rule 4 of PLAN 5.37
# "レビュー実験の D4 の回" and criteria.md say, with 2 lines of context).
set -eu
W=/Users/shima/Claude/ai-compare-runs/shljs-2b704c1/experiments/ai-compare
v=$1 w=$2 out=$3 c=$W/review/criteria.md
f=server.js; [ "$w" = shljs ] && f=server.shljs
{
  sed -n 1,27p "$c"
  awk -v v="## $v:" 'index($0,v)==1{p=1;print;next} p&&/^## /{exit} p' "$c"
  echo
  echo "## The diff of the mistake (base, then FILE; the line numbers are those of FILE after the +)"
  echo
  echo '```diff'
  git diff --no-index -U2 "$W/debug/base/$w/$f" "$W/debug/$v/$w/$f" | sed 1,4d || true
  echo '```'
} > "$out"
