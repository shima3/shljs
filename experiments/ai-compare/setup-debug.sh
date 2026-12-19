#!/bin/bash
# Makes the folder of one debugging session (docs/PLAN-ja.md 5.37, stage 2;
# README.md, "Debugging tasks").
#   ./setup-debug.sh D1|D2|...|D12|D6f n|shljs|zx|bashroom DIR
# DIR gets the app with the planted mistake (server.js, server.shljs or
# server.mjs for zx), REPORT.md (the symptom, the same for all), TASKS.md
# (what the app does: tasks 1 to 4), the shown tests of tasks 1 to 4, and
# for D2 to D4 start-like-new-server.sh, which starts the app without a
# command, as the report says. DIR must not exist, and must be outside the shljs repository.
# For shljs, as setup-trial.sh: @shima3/shljs from npm (SHLJS_VERSION, or
# the latest) or, with SHLJS_FROM=checkout, from this clone; REFERENCE.md
# has only the sections of REFERENCE_SECTIONS ("1 2 4 5 6 7 8 10 11" by
# default, those of stage 3 of 5.35). GREP_OF_BASH: the first line of
# "grep --version" in the Bash tool of the session that runs the trials (it
# may be Claude Code's ugrep, not the grep of the PATH; PLAN 5.37), for the
# record; this script cannot see it. SERVER: a file that says what server
# the app runs on, put at the end of TASKS.md (setup-review.sh); without
# it, the operating system of this machine. EMIT=yes (shljs only): no
# REFERENCE.md, but server.emit.js, what shljs --emit prints for
# server.shljs (PLAN 5.37, the D4 round with the emitted JavaScript).
# bashroom: the ShlJS version whose command lines are bashroom lines (PLAN
# 5.37, the debugging round in bashroom), D1 to D4; its REFERENCE.md is
# REFERENCE_FILE (debug/REFERENCE-bashroom.md by default), not sections.
# REFERENCE_FILE (shljs or bashroom): a file put as REFERENCE.md as it is,
# in place of the sections. SHLJS_FROM=git: ShlJS from GitHub at the
# commit SHLJS_COMMIT (npm install github:shima3/shljs#SHA), so that every
# session and machine has the same ShlJS (the user's choice, 2026-12-18).
set -eu
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
case "${1-}" in D[1-9] | D1[0-2] | D6f) ;; *) echo "usage: $0 D1|D2|...|D12|D6f n|shljs|zx DIR" >&2; exit 2 ;; esac
case "${2-}" in n|shljs|zx|bashroom) ;; *) echo "usage: $0 D1|D2|...|D12|D6f n|shljs|zx|bashroom DIR" >&2; exit 2 ;; esac
bug=$1 way=$2 dir=${3-}
[ -n "$dir" ] || { echo "usage: $0 D1|D2|...|D12|D6f n|shljs|zx|bashroom DIR" >&2; exit 2; }
# Versions for the review experiment only (PLAN 5.37, the tasks from the
# record of ShlJS's own work): D12, whose symptom is a warning only, and
# D11, which failed its hidden test in fewer than 15 runs of 20 (0 on S5).
# setup-review.sh makes their folders with FOR_REVIEW=yes.
case $bug in D11 | D12)
  [ "${FOR_REVIEW-}" = yes ] || { echo "$0: $bug is for the review experiment only (PLAN 5.37): use setup-review.sh" >&2; exit 2; } ;;
esac
# ShlJS is installed for shljs and bashroom.
uses_shljs=no
case $way in shljs|bashroom) uses_shljs=yes ;; esac
[ -e "$dir" ] && { echo "$0: $dir is there already" >&2; exit 2; }
sections=${REFERENCE_SECTIONS:-1 2 4 5 6 7 8 10 11}
case "$sections" in *[!0-9\ ]*) echo "$0: REFERENCE_SECTIONS are numbers, such as \"1 2 5\"" >&2; exit 2 ;; esac
from=${SHLJS_FROM:-npm}
case "$from" in
  npm|checkout) ;;
  git) case "${SHLJS_COMMIT-}" in "" | *[!0-9a-f]*) echo "$0: SHLJS_FROM=git needs SHLJS_COMMIT, the SHA of a commit (hex)" >&2; exit 2 ;; esac ;;
  *) echo "$0: SHLJS_FROM is npm, checkout or git" >&2; exit 2 ;;
esac
emit=${EMIT:-no}
case "$emit" in no) ;; yes) [ "$way" = shljs ] || { echo "$0: EMIT=yes is for shljs only" >&2; exit 2; } ;; *) echo "$0: EMIT is yes or no" >&2; exit 2 ;; esac
reference=${REFERENCE_FILE-}
[ "$way" = bashroom ] && [ -z "$reference" ] && reference=$here/debug/REFERENCE-bashroom.md
if [ -n "$reference" ]; then
  [ "$uses_shljs" = yes ] || { echo "$0: REFERENCE_FILE is for shljs and bashroom" >&2; exit 2; }
  [ -f "$reference" ] || { echo "$0: no file $reference" >&2; exit 2; }
  reference=$(cd "$(dirname "$reference")" && pwd)/$(basename "$reference")
fi
mkdir -p "$dir"
dir=$(cd "$dir" && pwd)
case "$dir/" in "$repo"/*) rmdir "$dir"; echo "$0: $dir is in the repository" >&2; exit 2 ;; esac

file=server.js
[ "$uses_shljs" = yes ] && file=server.shljs
[ "$way" = zx ] && file=server.mjs
[ -f "$here/debug/$bug/$way/$file" ] || { rmdir "$dir"; echo "$0: no $way version of $bug" >&2; exit 2; }
cp "$here/debug/$bug/$way/$file" "$dir/$file"
# A version for the review only may have no REPORT.md (D12).
[ ! -f "$here/debug/$bug/REPORT.md" ] || cp "$here/debug/$bug/REPORT.md" "$dir/REPORT.md"
# zx: the package.json of the version, which names the version of zx
# (PLAN 5.37, the review round of D4 in zx).
if [ -f "$here/debug/$bug/$way/package.json" ]; then
  cp "$here/debug/$bug/$way/package.json" "$dir/package.json"
else
  printf '{ "private": true, "type": "module" }\n' > "$dir/package.json"
fi
mkdir -p "$dir/tests/shown"
cp "$here/tests/lib.js" "$dir/tests/"
# The tasks of the app: debug/tasks.txt, or all four (D9 has tasks 1 and
# 3 only: PLAN 5.37). They keep their numbers.
tasks=$(awk -v b="$bug" '$1 == b { print $2 }' "$here/debug/tasks.txt")
tasks=$(echo "${tasks:-1234}" | sed 's/./& /g')
for i in $tasks; do cp "$here/tests/shown/task$i.test.js" "$dir/tests/shown/"; done
cp "$here/tests/debug/shown-regex.test.js" "$dir/tests/shown/task3-re.test.js"
# Task 3 gets GET /search?re=PATTERN in the debugging tasks (PLAN 5.37).
# Task 1 gets what a failure of ImageMagick does (PLAN 5.37, 2026-12-13;
# tasks/task1.md of 5.35 is as it was).
for i in $tasks; do
  if [ "$i" = 1 ]; then
    awk -v f="$here/debug/task1-fail.md" '{ print } $0 == "  (201)." { while ((getline l < f) > 0) print l }' "$here/tasks/task1.md"
  else
    cat "$here/tasks/task$i.md"
  fi
  [ "$i" = 3 ] && cat "$here/debug/task3-re.md"
  echo
done > "$dir/TASKS.md"
grep -q "any other reason" "$dir/TASKS.md" || { echo "$0: debug/task1-fail.md was not put into TASKS.md (no line \"  (201).\" in tasks/task1.md)" >&2; exit 1; }
# The server, at the end of TASKS.md: the file of SERVER (setup-review.sh),
# or else the operating system of this machine, on which the session runs
# and its result is judged (PLAN 5.37, 2026-12-13).
if [ -n "${SERVER-}" ]; then
  cat "$SERVER" >> "$dir/TASKS.md"
else
  case $(uname -s) in
    Darwin) os="$(sw_vers -productName) $(sw_vers -productVersion)" ;;
    Linux) os=$( (. /etc/os-release && echo "$PRETTY_NAME") 2> /dev/null || uname -sr) ;;
    *) os=$(uname -sr) ;;
  esac
  printf '# The server\n\nThe app runs on a server with the same operating system as this\nmachine: %s.\n' "$os" >> "$dir/TASKS.md"
fi
missing=$(awk -v b="$bug" '$1 == b { $1 = ""; sub(/^ /, ""); print }' "$here/debug/missing.txt")
if [ -n "$missing" ]; then
  sed "s/^missing=\"MISSING\"$/missing=\"$missing\"/" "$here/debug/start-like-new-server.sh" > "$dir/start-like-new-server.sh"
  chmod +x "$dir/start-like-new-server.sh"
fi

shljs=none
commit=
if [ "$uses_shljs" = yes ] && [ "$from" = checkout ]; then
  commit=$(git -C "$repo" rev-parse --short HEAD)
  tgz="$(dirname "$dir")/$(basename "$dir").shljs.tgz"
  tmp=$(mktemp -d)
  name=$(cd "$repo" && npm pack --silent --pack-destination "$tmp")
  mv "$tmp/$name" "$tgz"
  rmdir "$tmp"
  (cd "$dir" && npm install --no-audit --no-fund --silent "$tgz")
elif [ "$uses_shljs" = yes ] && [ "$from" = git ]; then
  commit=$SHLJS_COMMIT
  (cd "$dir" && npm install --no-audit --no-fund --silent "github:shima3/shljs#$SHLJS_COMMIT")
elif [ "$uses_shljs" = yes ]; then
  (cd "$dir" && npm install --no-audit --no-fund --silent "@shima3/shljs@${SHLJS_VERSION:-latest}")
fi
# zx from npm, the version of package.json; not with ZX_INSTALL=no
# (setup-review.sh: a review has no node_modules).
zx=none
if [ "$way" = zx ] && [ "${ZX_INSTALL-}" != no ]; then
  (cd "$dir" && npm install --no-audit --no-fund --silent)
  zx=$(node -p 'require(process.argv[1]).version' "$dir/node_modules/zx/package.json")
fi
if [ "$uses_shljs" = yes ]; then
  sed -i.bak 's|^//   node server.js \[PORT \[DATA\]\]|//   shljs server.shljs [PORT [DATA]]|' "$dir/$file"
  rm "$dir/$file.bak"
  if [ "$emit" = yes ]; then
    (cd "$dir" && node_modules/.bin/shljs --emit server.shljs > server.emit.js)
    sections=none
  elif [ -n "$reference" ]; then
    cp "$reference" "$dir/REFERENCE.md"
    sections="file $(basename "$reference")"
  else
    awk -v keep=" $sections " '
      NR == 1 { print; print ""; print "This copy has only the sections of the reference that this work needs: " substr(keep, 2, length(keep) - 2) "."; print "A number in brackets, such as (13), may name a section that is not here."; print ""; next }
      /^## / { on = 0; if (match($0, /^## [0-9]+\./)) { n = substr($0, 4, RLENGTH - 4); on = index(keep, " " n " ") > 0 } }
      on' "$dir/node_modules/@shima3/shljs/docs/REFERENCE.md" > "$dir/REFERENCE.md"
  fi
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
  "zx": "$zx",
  "os": "$(uname -sr)",
  "model": "${MODEL:-}",
  "reference_sections": "$([ "$uses_shljs" = yes ] && echo "$sections" || echo none)",
  "emit": "$emit",
  "missing": "$missing",
  "grep_of_path": "$(command grep --version 2>&1 | head -1 | sed 's/["\\]/ /g')",
  "grep_of_bash": "$(printf '%s' "${GREP_OF_BASH-}" | sed 's/["\\]/ /g')"
}
JSON
echo "made $dir; the record is $record"
