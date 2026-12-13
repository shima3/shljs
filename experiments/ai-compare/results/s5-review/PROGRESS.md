# Progress (the runner's own notes, for after a compaction)
- Reviews: batch 1 (app01-06) and 2 (app07-12) done and extracted
  (NAME.review.md, NAME.calls.json, NAME.transcript.jsonl; counts in
  notified.tsv). Batch 3 (app13-18) done and extracted too: all 18 reviews are in.
- Extract: node extract.mjs SUBAGENTS/agent-ID.jsonl appNN (subagents of
  the runner's session: C:/Users/shima/.claude/projects/C--Users-shima-tmp-shljs/d92fa432-b13c-40df-9fea-cf8ec8d60f55/subagents).
- Next: judges, two per review, with appNN.judge-input.md (made), the review
  and the reviewed file (C:/Users/shima/review-apps/appNN/server.*); answers
  into appNN.judge1.md / judge2.md. Then summary.md, counts.md, PR.
- Bash calls of reviewers so far only read (wc -l, grep -n, cat).
- notes.txt: REFERENCE.md has no section 3 (command functions), used by D6 ShlJS.
- Judges: run judge1 for app01-18 in batches of 6, then judge2; prompt in README 'The prompt of a judging session', answer short; save the answer as appNN.judge1.md / judge2.md (from the hand-back, by extract-like script or by hand).
- Judge agents in judges.tsv (app, judge1/2, agent id). Save answers: node extract.mjs SUBAGENTS/agent-ID.jsonl appNN.judgeK (writes appNN.judgeK.review.md; rename to appNN.judgeK.md).
- verdicts.txt has the short verdicts as they arrive.
- judge1 done for all 18 (2026-12-13). Next: judge2, same prompts.
- counts.md and summary.md written. Next: results PR (experiments/ai-compare/results/s5-review), update #161.
- #168 (2026-12-13): D6-shljs-2 (the version of #165, main 57d67fa) as app19; review agent in agents.tsv. Then 2 judges, PLAN line, PR.
