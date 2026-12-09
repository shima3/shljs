#!/bin/bash
# Makes the folder of one trial (README.md, "One trial"), or of the first
# task of one session (README.md, "One session").
#   ./setup-trial.sh n|shljs TASKS DIR [PREV]
# TASKS are the tasks in the order they are done, up to this one: 1, 12 or
# 123 for the chain of trials, 3 for the first task of the session N312.
# The shown tests of all of them are put in DIR, and the last one is
# TASK.md. DIR must not exist, and must be outside the shljs repository.
# PREV is the folder of the trial of the task before, whose code is the
# start; without it, the start is skeleton/server.js (TASKS of one task).
# For shljs, it installs @shima3/shljs from npm (SHLJS_VERSION, or the
# latest) and copies its docs/REFERENCE.md into DIR. With
# SHLJS_FROM=checkout, it installs instead the package that npm pack makes
# from the commit of this clone, kept beside DIR as DIR.shljs.tgz; the
# clone must have no changes and no untracked files.
# With REFERENCE_SECTIONS="1 2 4 ...", the REFERENCE.md of DIR has only
# the title, a line that says so, and those sections (stage 3).
set -eu
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
case "${1-}" in n|shljs) ;; *) echo "usage: $0 n|shljs TASKS DIR [PREV]" >&2; exit 2 ;; esac
way=$1 tasks=${2-} dir=${3-} prev=${4-}
. "$here/tasks.sh"
check_tasks "$tasks" || exit 2
task=${tasks#"${tasks%?}"}
from=${SHLJS_FROM:-npm}
sections=${REFERENCE_SECTIONS:-}
case "$sections" in *[!0-9\ ]*) echo "$0: REFERENCE_SECTIONS are numbers, such as \"1 2 5\"" >&2; exit 2 ;; esac
case "$from" in npm|checkout) ;; *) echo "$0: SHLJS_FROM is npm or checkout" >&2; exit 2 ;; esac
if [ "$way" = shljs ] && [ "$from" = checkout ]; then
  # npm pack takes untracked files too (S9's review, shima3/shljs#109).
  [ -z "$(git -C "$repo" status --porcelain)" ] || { echo "$0: the clone has changes or untracked files; commit, stash or remove them, so that the package is the commit" >&2; exit 2; }
fi
[ -n "$dir" ] || { echo "$0: no DIR" >&2; exit 2; }
[ ! -e "$dir" ] || { echo "$0: $dir exists" >&2; exit 2; }
if [ "${#tasks}" -gt 1 ] && [ -z "$prev" ]; then echo "$0: tasks $tasks need PREV" >&2; exit 2; fi
if [ "${#tasks}" = 1 ] && [ -n "$prev" ]; then echo "$0: the first task has no PREV" >&2; exit 2; fi
# PREV has the shown tests of the tasks before this one (M1's review, #117).
if [ -n "$prev" ] && [ "$(shown_tasks "$prev")" != "$(sorted "${tasks%?}")" ]; then
  echo "$0: $prev has the tests of tasks $(shown_tasks "$prev"), not of ${tasks%?}" >&2; exit 2
fi
mkdir -p "$dir"
dir=$(cd "$dir" && pwd)
case "$dir/" in "$repo"/*) rmdir "$dir"; echo "$0: $dir is in the repository" >&2; exit 2 ;; esac

file=server.js
[ "$way" = shljs ] && file=server.shljs
if [ -n "$prev" ]; then cp "$prev/$file" "$dir/$file"; else cp "$here/skeleton/server.js" "$dir/$file"; fi
if [ "$way" = shljs ]; then
  sed -i.bak 's|^//   node server.js \[PORT \[DATA\]\]|//   shljs server.shljs [PORT [DATA]]|' "$dir/$file"
  rm "$dir/$file.bak"
fi
printf '{ "private": true, "type": "module" }\n' > "$dir/package.json"
mkdir -p "$dir/tests/shown"
cp "$here/tests/lib.js" "$dir/tests/"
for i in $(each_task "$tasks"); do cp "$here/tests/shown/task$i.test.js" "$dir/tests/shown/"; done
cp "$here/tasks/task$task.md" "$dir/TASK.md"

shljs=none
commit=
if [ "$way" = shljs ] && [ "$from" = checkout ]; then
  # The files that npm publish would send, as a copy: the trial cannot
  # read the repository through it (npm install DIR would link it).
  commit=$(git -C "$repo" rev-parse --short HEAD)
  tgz="$(dirname "$dir")/$(basename "$dir").shljs.tgz"
  tmp=$(mktemp -d)
  name=$(cd "$repo" && npm pack --silent --pack-destination "$tmp")
  mv "$tmp/$name" "$tgz"
  rmdir "$tmp"
  (cd "$dir" && npm install --no-audit --no-fund --silent "$tgz")
elif [ "$way" = shljs ]; then
  (cd "$dir" && npm install --no-audit --no-fund --silent "@shima3/shljs@${SHLJS_VERSION:-latest}")
fi
if [ "$way" = shljs ] && [ -n "$sections" ]; then
  # The title, a line on what is left out, and the sections named.
  awk -v keep=" $sections " '
    NR == 1 { print; print ""; print "This copy has only the sections of the reference that this work needs: " substr(keep, 2, length(keep) - 2) "."; print "A number in brackets, such as (13), may name a section that is not here."; print ""; next }
    /^## / { on = 0; if (match($0, /^## [0-9]+\./)) { n = substr($0, 4, RLENGTH - 4); on = index(keep, " " n " ") > 0 } }
    on' "$dir/node_modules/@shima3/shljs/docs/REFERENCE.md" > "$dir/REFERENCE.md"
elif [ "$way" = shljs ]; then
  cp "$dir/node_modules/@shima3/shljs/docs/REFERENCE.md" "$dir/REFERENCE.md"
fi
if [ "$way" = shljs ]; then
  shljs=$(node -p 'require(process.argv[1]).version' "$dir/node_modules/@shima3/shljs/package.json")
fi
cat > "$here/.trial-$$.json" <<JSON
{
  "way": "$way",
  "task": $task,
  "tasks": "$tasks",
  "dir": "$dir",
  "prev": "${prev}",
  "date": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "node": "$(node --version)",
  "shljs": "$shljs",
  "shljs_from": "$from${commit:+ $commit}",
  "os": "$(uname -sr)",
  "model": "${MODEL:-}",
  "reference_sections": "${sections:-all}"
}
JSON
record="$(dirname "$dir")/$(basename "$dir").record.json"
mv "$here/.trial-$$.json" "$record"
echo "made $dir; the record is $record"
