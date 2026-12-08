#!/bin/bash
# Gives the next task of one session (README.md, "One session").
#   ./next-task.sh TASKS DIR
# TASKS are the tasks done in DIR and then the next one: 31 when task 3 is
# done and task 1 is next. First it keeps a copy of DIR, the code at the
# end of the tasks done, beside DIR as DIR.after-DONE (DIR.after-3), so that
# run-hidden.sh can test it later. Then it puts the shown tests of the next
# task in DIR and its text as TASK.md, and adds a line to DIR.steps.txt
# with the time.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
. "$here/tasks.sh"
tasks=${1-} dir=${2-}
[ -n "$tasks" ] && [ -n "$dir" ] || { echo "usage: $0 TASKS DIR" >&2; exit 2; }
check_tasks "$tasks" || exit 2
[ "${#tasks}" -gt 1 ] || { echo "$0: TASKS are the tasks done and the next one, such as 31" >&2; exit 2; }
[ -d "$dir" ] || { echo "$0: no folder $dir" >&2; exit 2; }
dir=$(cd "$dir" && pwd)
done_=${tasks%?}
next=${tasks#"$done_"}
# The shown tests in DIR say which tasks were given.
have=$(cd "$dir/tests/shown" && ls task*.test.js | sed 's/task\(.\)\.test\.js/\1/' | sort | tr -d '\n')
want=$(each_task "$done_" | tr ' ' '\n' | grep . | sort | tr -d '\n')
[ "$have" = "$want" ] || { echo "$0: $dir has the tests of tasks $have, not of $done_" >&2; exit 2; }
keep="$dir.after-$done_"
[ ! -e "$keep" ] || { echo "$0: $keep exists" >&2; exit 2; }
# node_modules too, so that a ShlJS app runs there; -R copies the links of
# node_modules/.bin as links.
cp -R "$dir" "$keep"
cp "$here/tests/shown/task$next.test.js" "$dir/tests/shown/"
cp "$here/tasks/task$next.md" "$dir/TASK.md"
echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) done $done_, kept as $(basename "$keep"); task $next given" >> "$dir.steps.txt"
echo "kept $keep; task $next is in $dir/TASK.md"
