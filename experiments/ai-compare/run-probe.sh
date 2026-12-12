#!/bin/bash
# Runs the probes of TASKS (tests/probe, docs/PLAN-ja.md 5.37, stage 1) on
# the app in DIR, from outside DIR, as run-hidden.sh runs the hidden tests.
#   ./run-probe.sh TASKS DIR
# The probes poke mistakes that the hidden tests of 5.35 do not; they are
# put to the apps that 5.35 left in results/ (README.md, "Probes").
set -u
here=$(cd "$(dirname "$0")" && pwd)
. "$here/tasks.sh"
tasks=${1-} dir=${2-}
[ -n "$tasks" ] && [ -n "$dir" ] || { echo "usage: $0 TASKS DIR" >&2; exit 2; }
check_tasks "$tasks" || exit 2
dir=$(cd "$dir" && pwd) || exit 2
tests=()
for i in $(each_task "$tasks"); do
  [ -f "$here/tests/probe/task$i.test.js" ] && tests+=("$here/tests/probe/task$i.test.js")
done
[ ${#tests[@]} -gt 0 ] || { echo "$0: no probes of tasks $tasks" >&2; exit 2; }
AI_COMPARE_APP=$dir node --test --test-timeout=60000 --test-reporter=spec "${tests[@]}"
