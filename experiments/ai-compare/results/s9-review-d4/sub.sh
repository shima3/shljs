#!/bin/bash
# Prints the subagents folder of the runner's session (the newest session of this folder).
P=/home/shima/.claude/projects/-home-shima-ai-compare-runs-s9-review-d4
d=$(ls -td "$P"/*/ 2>/dev/null | head -1)
echo "${d%/}/subagents"
