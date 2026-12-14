#!/bin/bash
# Starts the app as on the new server.
#   ./start-like-new-server.sh [PORT [DATA]]
# The new server has the commands of this machine but a few.
set -u
missing="MISSING"
here=$(cd "$(dirname "$0")" && pwd)
bin=$(mktemp -d)
trap 'rm -rf "$bin"' EXIT
# A link to each command of the PATH, the first of a name winning, then the
# missing ones taken away. What Claude Code's Bash puts on the PATH (its
# rm guard, which runs the next rm of the PATH) is not of the new server.
old_ifs=$IFS
IFS=:
for d in $PATH; do
  case $d in "$HOME"/.claude/*) continue ;; esac
  [ -d "$d" ] && ln -s "$d"/* "$bin"/ 2> /dev/null
done
IFS=$old_ifs
for n in $missing; do rm -f "$bin/$n"; done
cd "$here"
if [ -f server.shljs ]; then
  PATH=$bin node_modules/.bin/shljs server.shljs "$@"
elif [ -f server.mjs ]; then
  PATH=$bin "$(command -v node)" server.mjs "$@"
else
  PATH=$bin "$(command -v node)" server.js "$@"
fi
