#!/bin/bash
# After a session of stage 2: ./finish.sh NAME AGENTID  (NAME like S43-1)
# Saves the subagent's transcript, runs run-hidden.sh on the kept copy and
# the folder, and prints the lines added per task and the counts by part.
export PATH=~/ai-compare-tools/bin:$PATH
cd ~/ai-compare-runs/s9-stage2
name=$1 id=$2
order=${name:1:2}
H=~/shljs/experiments/ai-compare/run-hidden.sh
t=$(find ~/.claude/projects/-home-shima-ai-compare-runs-s9-stage2 -name "agent-$id.jsonl" | head -1)
[ -n "$t" ] || { echo "no transcript agent-$id.jsonl"; exit 1; }
cp "$t" $name.transcript.jsonl
f=server.js; [ "${name:0:1}" = S ] && f=server.shljs
sk=$(mktemp); sed 's|^//   node server.js \[PORT \[DATA\]\]|//   shljs server.shljs [PORT [DATA]]|' ~/shljs/experiments/ai-compare/skeleton/server.js > $sk
prev=$sk
for k in 1 2; do
  tasks=${order:0:$k}; d=$name.after-$tasks; out=$d.hidden.txt
  [ $k = 2 ] && { d=$name; out=$name.hidden.txt; }
  [ -d $d ] || { echo "$d missing"; continue; }
  $H $tasks $d > $out 2>&1
  echo "task ${order:$k-1:1} ($d): lines $(diff $prev $d/$f | grep -c '^>'); $(grep -E '^ℹ (tests|fail)' $out | tr '\n' ' ')"
  prev=$d/$f
done
rm $sk
grep -n child_process $name/$f | head -3
python3 count.py $name.transcript.jsonl
