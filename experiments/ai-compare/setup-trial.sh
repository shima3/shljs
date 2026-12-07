#!/bin/bash
# Makes the folder of one trial (README.md, "One trial").
#   ./setup-trial.sh n|shljs TASK DIR [PREV]
# DIR must not exist, and must be outside the shljs repository. PREV is the
# folder of the trial of the task before, whose code is the start; without
# it, the start is skeleton/server.js (task 1).
# For shljs, it installs @shima3/shljs from npm (SHLJS_VERSION, or the
# latest) and copies its docs/REFERENCE.md into DIR.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
case "${1-}" in n|shljs) ;; *) echo "usage: $0 n|shljs TASK DIR [PREV]" >&2; exit 2 ;; esac
way=$1 task=${2-} dir=${3-} prev=${4-}
case "$task" in 1|2|3) ;; *) echo "$0: TASK is 1, 2 or 3" >&2; exit 2 ;; esac
[ -n "$dir" ] || { echo "$0: no DIR" >&2; exit 2; }
[ ! -e "$dir" ] || { echo "$0: $dir exists" >&2; exit 2; }
if [ "$task" != 1 ] && [ -z "$prev" ]; then echo "$0: task $task needs PREV" >&2; exit 2; fi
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
i=1
while [ "$i" -le "$task" ]; do cp "$here/tests/shown/task$i.test.js" "$dir/tests/shown/"; i=$((i + 1)); done
cp "$here/tasks/task$task.md" "$dir/TASK.md"

shljs=none
if [ "$way" = shljs ]; then
  (cd "$dir" && npm install --no-audit --no-fund --silent "@shima3/shljs@${SHLJS_VERSION:-latest}")
  cp "$dir/node_modules/@shima3/shljs/docs/REFERENCE.md" "$dir/REFERENCE.md"
  shljs=$(node -p 'require(process.argv[1]).version' "$dir/node_modules/@shima3/shljs/package.json")
fi
cat > "$here/.trial-$$.json" <<JSON
{
  "way": "$way",
  "task": $task,
  "dir": "$dir",
  "prev": "${prev}",
  "date": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "node": "$(node --version)",
  "shljs": "$shljs",
  "os": "$(uname -sr)",
  "model": "${MODEL:-}"
}
JSON
record="$(dirname "$dir")/$(basename "$dir").record.json"
mv "$here/.trial-$$.json" "$record"
echo "made $dir; the record is $record"
