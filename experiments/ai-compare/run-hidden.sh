#!/bin/bash
# Runs the shown and hidden tests of TASKS on the app in DIR, from outside
# DIR, after the trial (README.md, "One trial" and "One session").
#   ./run-hidden.sh TASKS DIR
# TASKS are the tasks done in DIR: 123 after the chain of trials, 3 for
# DIR.after-3 of the session S312, 312 for its DIR at the end.
set -u
here=$(cd "$(dirname "$0")" && pwd)
. "$here/tasks.sh"
tasks=${1-} dir=${2-}
[ -n "$tasks" ] && [ -n "$dir" ] || { echo "usage: $0 TASKS DIR" >&2; exit 2; }
check_tasks "$tasks" || exit 2
dir=$(cd "$dir" && pwd) || exit 2
tests=()
for i in $(each_task "$tasks"); do
  tests+=("$here/tests/shown/task$i.test.js" "$here/tests/hidden/task$i.test.js")
done
AI_COMPARE_APP=$dir node --test --test-timeout=30000 --test-reporter=spec "${tests[@]}"
