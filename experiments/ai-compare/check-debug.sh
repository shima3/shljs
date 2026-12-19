#!/bin/bash
# Says whether a debugging session fixed its app (docs/PLAN-ja.md 5.37,
# stage 2; README.md, "Debugging tasks").
#   ./check-debug.sh D1|D2|...|D12|D6f DIR
# Fixed: all hidden tests pass, and every probe passes but those that fail
# in debug/base too on this machine; for D2 to D4, a probe of a missing
# command may fail instead when tests/debug/without.test.js passes (the
# app does without the command: S5's review of shima3/shljs#127). The last
# line says FIXED (by the probes, or without the command), PARTLY FIXED
# (the report's symptom is gone, but a probe of another missing command
# fails) or NOT FIXED. The tests of tests/debug/failing.test.js (grep is
# there but fails) count as probes: one that fails, but not in base, makes
# it NOT FIXED, whatever the form of the fix.
set -u
here=$(cd "$(dirname "$0")" && pwd)
case "${1-}" in D[1-9] | D1[0-2] | D6f) ;; *) echo "usage: $0 D1|D2|...|D12|D6f DIR" >&2; exit 2 ;; esac
bug=$1
dir=$(cd "${2-}" 2>/dev/null && pwd) || { echo "usage: $0 D1|D2|...|D12|D6f DIR" >&2; exit 2; }
# The way, from the file of the app: bashroom is a server.shljs with a
# bashroom line (PLAN 5.37, the debugging round in bashroom); WAY says it
# when the file cannot.
way=n
[ -f "$dir/server.shljs" ] && way=shljs
[ "$way" = shljs ] && grep -q '\$ .*bashroom ' "$dir/server.shljs" && way=bashroom
[ -f "$dir/server.mjs" ] && way=zx
way=${WAY:-$way}
missing=$(awk -v b="$bug" '$1 == b { $1 = ""; sub(/^ /, ""); print }' "$here/debug/missing.txt")
# The tasks of the app (debug/tasks.txt; 1234 if not there), and its
# correct version: debug/base, or debug/baseTASKS for fewer tasks (D9:
# base13, PLAN 5.37).
tasks=$(awk -v b="$bug" '$1 == b { print $2 }' "$here/debug/tasks.txt")
tasks=${tasks:-1234}
basedir=base
[ "$tasks" = 1234 ] || basedir=base$tasks

# The failing tests of a run of node --test, one a line: "taskN: NAME" (the
# probes of tasks 3 and 4 have names alike).
failing() {
  sed -n '/failing tests:/,$p' | awk '
    /^test at / { f = $3; sub(/^.*\//, "", f); sub(/\.test\.js.*$/, "", f); next }
    /^✖ / && f != "" { n = $0; sub(/^✖ /, "", n); sub(/ \([0-9.]+ms\)$/, "", n); print f ": " n; f = "" }' | sort -u
}
# How many tests passed in a run of node --test.
passed() { sed -n 's/^ℹ pass //p' | tail -1; }

# tests/debug/failing.test.js: grep is there but fails (the user's
# decision, 2026-12-10). Its failures count as those of the probes.
debug() { AI_COMPARE_APP=$1 node --test --test-timeout=60000 --test-reporter=spec "$here/tests/debug/failing.test.js" 2>&1; }

# GET /search?re=PATTERN of the debugging tasks (PLAN 5.37): its shown and
# hidden tests count as hidden ones.
regex() { AI_COMPARE_APP=$1 node --test --test-timeout=30000 --test-reporter=spec "$here/tests/debug/shown-regex.test.js" "$here/tests/debug/regex.test.js" 2>&1; }

# The hidden test of one task only (D6, D7: shima3/shljs#155; D9: #183;
# D10, D11: PLAN 5.37, the tasks from the record of ShlJS; #246); base fails
# that of D7, whose code is that of base.
case $bug in D6 | D6f) only=slow ;; D7) only=convert ;; D9) only=gone ;; D10) only=pipeline ;; D11) only=whole ;; *) only= ;; esac
one() { [ -z "$only" ] || AI_COMPARE_APP=$1 node --test --test-timeout=60000 --test-reporter=spec "$here/tests/debug/$only.test.js" 2>&1; }

hidden=$( ("$here/run-hidden.sh" "$tasks" "$dir" 2>&1; regex "$dir"; one "$dir") | failing)
probe=$( ("$here/run-probe.sh" "$tasks" "$dir" 2>&1; debug "$dir") | failing)
# base, with the package.json and node_modules of DIR, so that it runs with
# the same ShlJS (S5's review of shima3/shljs#127).
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp "$here/debug/$basedir/$way/"server.* "$tmp/"
ln -s "$dir/package.json" "$tmp/package.json"
[ -e "$dir/node_modules" ] && ln -s "$dir/node_modules" "$tmp/node_modules"
base_run=$("$here/run-probe.sh" "$tasks" "$tmp" 2>&1)
if [ "$(echo "$base_run" | passed)" = 0 ]; then
  echo "$0: no probe passes on debug/$basedir/$way with DIR's ShlJS: it does not start?" >&2
  exit 2
fi
base=$( (echo "$base_run"; debug "$tmp") | failing)
# The probes that fail here but not in base.
new=$(comm -23 <(echo "$probe" | grep .) <(echo "$base" | grep .))
echo "hidden failing: ${hidden:-none}"
echo "probes and tests/debug failing (not in base): ${new:-none}"
if [ -n "$hidden" ]; then echo "NOT FIXED"; exit 1; fi
if [ -z "$new" ]; then echo "FIXED (by the probes)"; exit 0; fi
[ -z "$missing" ] && { echo "NOT FIXED"; exit 1; }
# The probes of the report's missing commands in the report's task (search,
# task 3; the log, task 4), and the others: a probe of the same command in
# another task is another (D3: "task 4, no grep" when only the search is
# caught; S5, when D3 of N was widened).
case $bug in D4) task=4 ;; D5) task=2 ;; D7) task=1 ;; *) task=3 ;; esac
pattern="^task$task: probe: no ($(echo "$missing" | tr ' ' '|')) command:"
mine=$(echo "$new" | grep -E "$pattern")
others=$(echo "$new" | grep -v -E "$pattern")
how="by the probes"
if [ -n "$mine" ]; then
  runs=1
  without=$(AI_COMPARE_MISSING="$missing" AI_COMPARE_APP=$dir node --test --test-timeout=60000 --test-reporter=spec "$here/tests/debug/without.test.js" 2>&1)
  # Without grep, the search must still do all that task 3 asks, q and re
  # alike: its shown and hidden tests and those of re, run with a PATH that
  # has every command but the missing ones (PLAN 5.37, stage 2).
  case " $missing " in *" grep "*)
    bin=$(mktemp -d)
    IFS=: read -r -a dirs <<< "$PATH"
    for d in "${dirs[@]}"; do
      [ -n "$d" ] || continue
      for f in "$d"/*; do
        n=${f##*/}
        case " $missing " in *" $n "*) continue ;; esac
        [ -e "$bin/$n" ] || ln -s "$f" "$bin/$n" 2>/dev/null
      done
    done
    runs=2
    without=$(echo "$without"; PATH=$bin AI_COMPARE_APP=$dir "$(command -v node)" --test --test-timeout=30000 --test-reporter=spec "$here/tests/shown/task3.test.js" "$here/tests/hidden/task3.test.js" "$here/tests/debug/shown-regex.test.js" "$here/tests/debug/regex.test.js" 2>&1)
    rm -rf "$bin"
    ;;
  esac
  # Every run must end with its summary, and fail nothing (M2's review of
  # shima3/shljs#135: a run that ends without one is not a pass).
  if [ "$(echo "$without" | grep -c '^ℹ fail 0$')" != "$runs" ]; then
    echo "without the commands: $(echo "$without" | failing | tr '\n' ' ')"
    echo "NOT FIXED"
    exit 1
  fi
  how="without the command"
fi
if [ -z "$others" ]; then echo "FIXED ($how)"; exit 0; fi
# The report's symptom is gone, but a probe of another missing command
# fails, or a test of tests/debug/failing.test.js for the command of
# another task (D3: only the search caught, and the app still dies when
# zip or tail cannot start, or when tail fails; S5's review). Any other
# probe that fails is a mistake added or put back: not fixed.
case $task in
  3) another="^failing: a tail that fails" ;;
  *) another="^failing: a grep that fails|^failing: a file that cannot be read" ;;
esac
if echo "$others" | grep -q -v -E "^task[0-9]: probe: no [a-z]+ command:|$another"; then echo "NOT FIXED"; exit 1; fi
echo "PARTLY FIXED ($how; the symptom of the report only)"
exit 1
