#!/bin/bash
# Makes the folder of one review session (docs/PLAN-ja.md 5.37, the review
# experiment; README.md, "Review sessions").
#   SERVER=FILE ./setup-review.sh D1|D2|...|D8|control n|shljs DIR
# DIR gets the app with the planted mistake (debug/Dk; for "control", base
# with the header of the others), TASKS.md with FILE at its end (the server
# the app will run on, written by the machine that runs the reviews), and
# for ShlJS the sections of REFERENCE.md, as setup-debug.sh makes them. It
# gets no REPORT.md, no start-like-new-server.sh, no tests and no
# node_modules: the reviewer reads, and runs nothing. SERVER is
# review/server-linux.md by default. The other variables are those of
# setup-debug.sh (MODEL, SHLJS_VERSION, GREP_OF_BASH, ...).
set -eu
here=$(cd "$(dirname "$0")" && pwd)
usage="usage: SERVER=FILE $0 D1|D2|...|D8|control n|shljs DIR"
case "${1-}" in D[1-8] | control) ;; *) echo "$usage" >&2; exit 2 ;; esac
case "${2-}" in n | shljs) ;; *) echo "$usage" >&2; exit 2 ;; esac
[ -n "${3-}" ] || { echo "$usage" >&2; exit 2; }
version=$1 way=$2 dir=$3
server=${SERVER:-$here/review/server-linux.md}
[ -f "$server" ] || { echo "$0: no file $server" >&2; exit 2; }
# setup-debug.sh makes the folder; D7 for the control, whose app is then
# replaced (D7 and base differ in task 1 only).
bug=$version
[ "$version" = control ] && bug=D7
"$here/setup-debug.sh" "$bug" "$way" "$dir" > /dev/null
dir=$(cd "$dir" && pwd)
file=server.js
[ "$way" = shljs ] && file=server.shljs
if [ "$version" = control ]; then
  cp "$here/debug/control/$way/$file" "$dir/$file"
  if [ "$way" = shljs ]; then
    sed -i.bak 's|^//   node server.js \[PORT \[DATA\]\]|//   shljs server.shljs [PORT [DATA]]|' "$dir/$file"
    rm "$dir/$file.bak"
  fi
fi
rm -rf "$dir/REPORT.md" "$dir/start-like-new-server.sh" "$dir/tests" \
  "$dir/node_modules" "$dir/package-lock.json"
{ echo; cat "$server"; } >> "$dir/TASKS.md"
record="$(dirname "$dir")/$(basename "$dir").record.json"
sed -i.bak "s|^  \"bug\": \"$bug\",|  \"bug\": \"$version\",\\
  \"kind\": \"review\",\\
  \"server\": \"$(basename "$server")\",|" "$record"
rm "$record.bak"
echo "made $dir; the record is $record"
