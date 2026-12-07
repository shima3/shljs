#!/bin/bash
# Runs the shown and hidden tests of tasks 1..TASK on the app in DIR, from
# outside DIR, after the trial (README.md, "One trial").
#   ./run-hidden.sh TASK DIR
set -u
here=$(cd "$(dirname "$0")" && pwd)
task=${1-} dir=${2-}
case "$task" in 1|2|3) ;; *) echo "usage: $0 TASK DIR" >&2; exit 2 ;; esac
dir=$(cd "$dir" && pwd) || exit 2
tests=()
i=1
while [ "$i" -le "$task" ]; do
  tests+=("$here/tests/shown/task$i.test.js" "$here/tests/hidden/task$i.test.js")
  i=$((i + 1))
done
AI_COMPARE_APP=$dir node --test --test-timeout=30000 --test-reporter=spec "${tests[@]}"
