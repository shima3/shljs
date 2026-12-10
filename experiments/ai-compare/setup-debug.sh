#!/bin/bash
# Makes the folder of one debugging session (docs/PLAN-ja.md 5.37, stage 2;
# README.md, "Debugging tasks").
#   ./setup-debug.sh D1|D2|D3|D4 n|shljs DIR
# DIR gets the app with the planted mistake (server.js or server.shljs),
# REPORT.md (the symptom, the same for n and shljs), TASKS.md (what the app
# does: tasks 1 to 4), the shown tests of tasks 1 to 4, and for D2 to D4
# start-like-new-server.sh, which starts the app without a command, as the
# report says. DIR must not exist, and must be outside the shljs repository.
# For shljs, as setup-trial.sh: @shima3/shljs from npm (SHLJS_VERSION, or
# the latest) or, with SHLJS_FROM=checkout, from this clone; REFERENCE.md
# has only the sections of REFERENCE_SECTIONS ("1 2 4 5 6 7 8 10 11" by
# default, those of stage 3 of 5.35). GREP_OF_BASH: the first line of
# "grep --version" in the Bash tool of the session that runs the trials (it
# may be Claude Code's ugrep, not the grep of the PATH; PLAN 5.37), for the
# record; this script cannot see it.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
case "${1-}" in D1|D2|D3|D4) ;; *) echo "usage: $0 D1|D2|D3|D4 n|shljs DIR" >&2; exit 2 ;; esac
case "${2-}" in n|shljs) ;; *) echo "usage: $0 D1|D2|D3|D4 n|shljs DIR" >&2; exit 2 ;; esac
bug=$1 way=$2 dir=${3-}
[ -n "$dir" ] || { echo "usage: $0 D1|D2|D3|D4 n|shljs DIR" >&2; exit 2; }
[ -e "$dir" ] && { echo "$0: $dir is there already" >&2; exit 2; }
sections=${REFERENCE_SECTIONS:-1 2 4 5 6 7 8 10 11}
case "$sections" in *[!0-9\ ]*) echo "$0: REFERENCE_SECTIONS are numbers, such as \"1 2 5\"" >&2; exit 2 ;; esac
from=${SHLJS_FROM:-npm}
mkdir -p "$dir"
dir=$(cd "$dir" && pwd)
case "$dir/" in "$repo"/*) rmdir "$dir"; echo "$0: $dir is in the repository" >&2; exit 2 ;; esac

file=server.js
[ "$way" = shljs ] && file=server.shljs
cp "$here/debug/$bug/$way/$file" "$dir/$file"
cp "$here/debug/$bug/REPORT.md" "$dir/REPORT.md"
printf '{ "private": true, "type": "module" }\n' > "$dir/package.json"
mkdir -p "$dir/tests/shown"
cp "$here/tests/lib.js" "$dir/tests/"
for i in 1 2 3 4; do cp "$here/tests/shown/task$i.test.js" "$dir/tests/shown/"; done
cp "$here/tests/debug/shown-regex.test.js" "$dir/tests/shown/task3-re.test.js"
# Task 3 gets GET /search?re=PATTERN in the debugging tasks (PLAN 5.37).
for i in 1 2 3 4; do
  cat "$here/tasks/task$i.md"
  [ "$i" = 3 ] && cat "$here/debug/task3-re.md"
  echo
done > "$dir/TASKS.md"
missing=$(awk -v b="$bug" '$1 == b { $1 = ""; sub(/^ /, ""); print }' "$here/debug/missing.txt")
if [ -n "$missing" ]; then
  sed "s/^missing=\"MISSING\"$/missing=\"$missing\"/" "$here/debug/start-like-new-server.sh" > "$dir/start-like-new-server.sh"
  chmod +x "$dir/start-like-new-server.sh"
fi

shljs=none
commit=
if [ "$way" = shljs ] && [ "$from" = checkout ]; then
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
if [ "$way" = shljs ]; then
  sed -i.bak 's|^//   node server.js \[PORT \[DATA\]\]|//   shljs server.shljs [PORT [DATA]]|' "$dir/$file"
  rm "$dir/$file.bak"
  awk -v keep=" $sections " '
    NR == 1 { print; print ""; print "This copy has only the sections of the reference that this work needs: " substr(keep, 2, length(keep) - 2) "."; print "A number in brackets, such as (13), may name a section that is not here."; print ""; next }
    /^## / { on = 0; if (match($0, /^## [0-9]+\./)) { n = substr($0, 4, RLENGTH - 4); on = index(keep, " " n " ") > 0 } }
    on' "$dir/node_modules/@shima3/shljs/docs/REFERENCE.md" > "$dir/REFERENCE.md"
  shljs=$(node -p 'require(process.argv[1]).version' "$dir/node_modules/@shima3/shljs/package.json")
fi
record="$(dirname "$dir")/$(basename "$dir").record.json"
cat > "$record" <<JSON
{
  "bug": "$bug",
  "way": "$way",
  "dir": "$dir",
  "date": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "node": "$(node --version)",
  "shljs": "$shljs",
  "shljs_from": "$from${commit:+ $commit}",
  "os": "$(uname -sr)",
  "model": "${MODEL:-}",
  "reference_sections": "$([ "$way" = shljs ] && echo "$sections" || echo none)",
  "missing": "$missing",
  "grep_of_path": "$(command grep --version 2>&1 | head -1 | sed 's/["\\]/ /g')",
  "grep_of_bash": "$(printf '%s' "${GREP_OF_BASH-}" | sed 's/["\\]/ /g')"
}
JSON
echo "made $dir; the record is $record"
