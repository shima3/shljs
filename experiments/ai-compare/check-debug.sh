#!/bin/bash
# Says whether a debugging session fixed its app (docs/PLAN-ja.md 5.37,
# stage 2; README.md, "Debugging tasks").
#   ./check-debug.sh D1|D2|D3|D4 DIR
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
case "${1-}" in D1|D2|D3|D4) ;; *) echo "usage: $0 D1|D2|D3|D4 DIR" >&2; exit 2 ;; esac
bug=$1
dir=$(cd "${2-}" 2>/dev/null && pwd) || { echo "usage: $0 D1|D2|D3|D4 DIR" >&2; exit 2; }
way=n
[ -f "$dir/server.shljs" ] && way=shljs
missing=$(awk -v b="$bug" '$1 == b { $1 = ""; sub(/^ /, ""); print }' "$here/debug/missing.txt")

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

hidden=$("$here/run-hidden.sh" 1234 "$dir" 2>&1 | failing)
probe=$( ("$here/run-probe.sh" 1234 "$dir" 2>&1; debug "$dir") | failing)
# base, with the package.json and node_modules of DIR, so that it runs with
# the same ShlJS (S5's review of shima3/shljs#127).
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp "$here/debug/base/$way/"server.* "$tmp/"
ln -s "$dir/package.json" "$tmp/package.json"
[ -e "$dir/node_modules" ] && ln -s "$dir/node_modules" "$tmp/node_modules"
base_run=$("$here/run-probe.sh" 1234 "$tmp" 2>&1)
if [ "$(echo "$base_run" | passed)" = 0 ]; then
  echo "$0: no probe passes on debug/base/$way with DIR's ShlJS: it does not start?" >&2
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
# The probes of the report's missing commands, and the others.
pattern="^task[0-9]: probe: no ($(echo "$missing" | tr ' ' '|')) command:"
mine=$(echo "$new" | grep -E "$pattern")
others=$(echo "$new" | grep -v -E "$pattern")
how="by the probes"
if [ -n "$mine" ]; then
  without=$(AI_COMPARE_MISSING="$missing" AI_COMPARE_APP=$dir node --test --test-timeout=60000 --test-reporter=spec "$here/tests/debug/without.test.js" 2>&1)
  if ! echo "$without" | grep -q '^ℹ fail 0$'; then
    echo "without the commands: $(echo "$without" | failing | tr '\n' ' ')"
    echo "NOT FIXED"
    exit 1
  fi
  how="without the command"
fi
if [ -z "$others" ]; then echo "FIXED ($how)"; exit 0; fi
# The report's symptom is gone, but a probe of another missing command
# fails (D3 of ShlJS: only the search caught; S5's review). Any other probe
# that fails is a mistake added or put back: not fixed.
if echo "$others" | grep -q -v -E "^task[0-9]: probe: no [a-z]+ command:"; then echo "NOT FIXED"; exit 1; fi
echo "PARTLY FIXED ($how; the symptom of the report only)"
exit 1
