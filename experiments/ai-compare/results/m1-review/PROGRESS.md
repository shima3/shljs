# Progress (the runner's own notes, for after a compaction)
- Round 2 on M1 (BRIEF.md). Folders made with setup-review.sh of 620c9c8,
  SHLJS_VERSION=0.3.1, moved to /Users/shima/review-apps-m1/appNN (names.tsv).
- Judge inputs made (make-judge-input.sh; all equal to S5's but D6-shljs, #172).
- Reviews in batches of 6 (app01-06, 07-12, 13-18); then judge1 x18, judge2 x18.
- Extract: node extract.mjs SUBAGENTS/agent-ID.jsonl appNN (copied from S5).
- Note: grep in the runner's Bash is a ugrep function; use `command grep`.
- Subagent transcripts: /private/tmp/claude-501/-Users-shima-ai-compare-runs-m1-review/e50b1daa-15c3-4817-b7c1-ed9894a060d6/tasks/ID.output (or ~/.claude/projects/-Users-shima-ai-compare-runs-m1-review/e50b1daa-.../subagents). Batch 1 launched (agents.tsv).
- Batch 1 extracted, all reads. Batch 2 (app07-12) next.
- Batch 2 extracted, all reads. Batch 3 (app13-18) next.
- All 18 reviews extracted, all reads. Judges: judge1 app01-09, app10-18, then judge2. judges.tsv; save with extract.mjs to appNN.judgeK (then rename .review.md -> .md).
- 36 judges done, saved (appNN.judgeK.md, .calls.json). counts.md, summary.md, README.md written.
  Done; no PR, no push (M1's main session puts this folder into the repo).
