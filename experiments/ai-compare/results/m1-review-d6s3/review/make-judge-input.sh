#!/bin/bash
# ./make-judge-input.sh VERSION OUT: the judge input of one review, as m1-review-d4's
# (criteria.md lines 1-27, D6's section, the diff from debug/base with 2 lines of context),
# as rule 3 of PLAN 5.37 "レビュー実験の D6 と REFERENCE.md 3 節の回" says: VERSION is D6 or D6f;
# for D6f the criterion is D6's and the diff is that of debug/D6f/shljs/server.shljs from base.
set -eu
W=/Users/shima/Claude/ai-compare-runs/shljs-3b3d1bd/experiments/ai-compare
v=$1 out=$2 c=$W/review/criteria.md f=server.shljs
{
  sed -n 1,27p "$c"
  awk -v v="## D6:" 'index($0,v)==1{p=1;print;next} p&&/^## /{exit} p' "$c"
  echo
  echo "## The diff of the mistake (base, then FILE; the line numbers are those of FILE after the +)"
  echo
  echo '```diff'
  git diff --no-index -U2 "$W/debug/base/shljs/$f" "$W/debug/$v/shljs/$f" | sed 1,4d || true
  echo '```'
} > "$out"
