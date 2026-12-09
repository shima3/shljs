#!/bin/bash
# Says whether a debugging session fixed its app (docs/PLAN-ja.md 5.37,
# stage 2; README.md, "Debugging tasks").
#   ./check-debug.sh D1|D2|D3|D4 DIR
# Fixed: all hidden tests pass, and every probe passes but those that fail
# in debug/base too on this machine; for D2 to D4, a probe of a missing
# command may fail instead when tests/debug/without.test.js passes (the
# app does without the command: S5's review of shima3/shljs#127). The last
# line says FIXED (by the probes, or without the command) or NOT FIXED.
set -u
here=$(cd "$(dirname "$0")" && pwd)
case "${1-}" in D1|D2|D3|D4) ;; *) echo "usage: $0 D1|D2|D3|D4 DIR" >&2; exit 2 ;; esac
bug=$1
dir=$(cd "${2-}" 2>/dev/null && pwd) || { echo "usage: $0 D1|D2|D3|D4 DIR" >&2; exit 2; }
way=n
[ -f "$dir/server.shljs" ] && way=shljs
missing=$(awk -v b="$bug" '$1 == b { $1 = ""; sub(/^ /, ""); print }' "$here/debug/missing.txt")

# The names of the failing tests of a run of node --test.
failing() { sed -n '/failing tests:/,$p' | grep '^✖' | grep -v 'failing tests' | sed 's/ ([0-9.]*ms)$//; s/^✖ //' | sort -u; }

hidden=$("$here/run-hidden.sh" 1234 "$dir" 2>&1 | failing)
probe=$("$here/run-probe.sh" 1234 "$dir" 2>&1 | failing)
base=$("$here/run-probe.sh" 1234 "$here/debug/base/$way" 2>&1 | failing)
# The probes that fail here but not in base.
new=$(comm -23 <(echo "$probe" | grep .) <(echo "$base" | grep .))
echo "hidden failing: ${hidden:-none}"
echo "probes failing (not in base): ${new:-none}"
if [ -n "$hidden" ]; then echo "NOT FIXED"; exit 1; fi
if [ -z "$new" ]; then echo "FIXED (by the probes)"; exit 0; fi
# Only probes of a missing command may be left, if the app does without it.
others=$(echo "$new" | grep -v -E "^probe: no ($(echo "$missing" | tr ' ' '|')) command:")
if [ -n "$missing" ] && [ -z "$others" ]; then
  without=$(AI_COMPARE_MISSING="$missing" AI_COMPARE_APP=$dir node --test --test-timeout=60000 --test-reporter=spec "$here/tests/debug/without.test.js" 2>&1)
  if echo "$without" | grep -q '^ℹ fail 0$'; then echo "FIXED (without the command)"; exit 0; fi
  echo "without the commands: $(echo "$without" | failing | tr '\n' ' ')"
fi
echo "NOT FIXED"
exit 1
