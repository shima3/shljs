#!/bin/bash
# The setup of one session, as BRIEF.md says: ./setup.sh NAME  (GREP_OF_BASH from the runner's Bash)
set -eu
cd /home/shima/ai-compare-runs/s9-debug-emit
n=$1; e=no; case $n in *-emit-*) e=yes ;; esac
MODEL=claude-opus-5-5 SHLJS_VERSION=0.3.2 EMIT=$e /home/shima/ai-compare-runs/shljs-6684938/experiments/ai-compare/setup-debug.sh D4 shljs "$PWD/$n"
p=$n/node_modules/@shima3/shljs
if [ $e = yes ]; then
  echo "before: $(find $p -name '*.md' | tr '\n' ' ')"
  rm -rf "$p/docs" && find "$p" -name '*.md' -delete
fi
echo "md left: [$(find $p -name '*.md' | tr '\n' ' ')]"
ls -d $p/bin $p/src $p/lib $p/editors $p/package.json
ls -a $p; ls -a $n
grep '"version"' $p/package.json
