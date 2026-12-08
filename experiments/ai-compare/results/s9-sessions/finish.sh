#!/bin/bash
# After a session: ./finish.sh NAME AGENTID  (NAME like S312)
# Saves the transcript, runs run-hidden.sh on each kept copy and the folder,
# and prints the counts and the lines added per task.
export PATH=~/ai-compare-tools/bin:$PATH
cd ~/ai-compare-runs/s9-sessions
name=$1 id=$2 order=${1:1}
H=~/shljs/experiments/ai-compare/run-hidden.sh
cp ~/.claude/projects/-home-shima-ai-compare-runs-s9-sessions/d87ef973-73f2-4120-a308-cb58e548b791/subagents/agent-$id.jsonl $name.transcript.jsonl
f=server.js; [ "${name:0:1}" = S ] && f=server.shljs
sk=$(mktemp); sed 's|^//   node server.js \[PORT \[DATA\]\]|//   shljs server.shljs [PORT [DATA]]|' ~/shljs/experiments/ai-compare/skeleton/server.js > $sk
[ $f = server.js ] && cp ~/shljs/experiments/ai-compare/skeleton/server.js $sk
prev=$sk
for k in 1 2 3; do
  t=${order:0:$k}; d=$name.after-$t; [ $k = 3 ] && d=$name
  [ -d $d ] || { echo "$d missing"; continue; }
  out=$d.hidden.txt; [ $k = 3 ] && out=$name.hidden.txt
  $H $t $d > $out 2>&1
  echo "task ${order:$k-1:1} ($d): lines $(diff $prev $d/$f | grep -c '^>'); $(grep -E '^ℹ (tests|fail)' $out | tr '\n' ' ')"
  prev=$d/$f
done
rm $sk
grep -n child_process $name/$f | head -3
python3 count.py $name.transcript.jsonl
