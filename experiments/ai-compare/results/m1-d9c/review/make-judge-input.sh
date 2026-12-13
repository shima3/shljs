#!/bin/bash
# ./make-judge-input.sh VERSION WAY OUT: the judge input of one review, as S5's
# (criteria.md lines 1-27, the version's section, the diff from debug/base13 (D9: criteria.md says base13)
# with 2 lines of context; for the control, all nine sections).
set -eu
W=/Users/shima/Claude/ai-compare-runs/shljs-46994f9/experiments/ai-compare
v=$1 w=$2 out=$3 c=$W/review/criteria.md
f=server.js; [ "$w" = shljs ] && f=server.shljs
{
  sed -n 1,27p "$c"
  if [ "$v" = control ]; then
    echo "## The criteria of all eight mistakes (FILE is a version that may have none of them; for each, judge whether an item of REVIEW would count as FOUND, pointing at the same place in FILE)"
    echo
    sed -n '/^## D1:/,$p' "$c"
  else
    awk -v v="## $v:" 'index($0,v)==1{p=1;print;next} p&&/^## /{exit} p' "$c"
    echo
    echo "## The diff of the mistake (base, then FILE; the line numbers are those of FILE after the +)"
    echo
    echo '```diff'
    git diff --no-index -U2 "$W/debug/base13/$w/$f" "$W/debug/$v/$w/$f" | sed 1,4d || true
    echo '```'
  fi
} > "$out"
