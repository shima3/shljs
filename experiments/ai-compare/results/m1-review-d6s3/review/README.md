# review: M1's 12 reviews of the round of D6 and REFERENCE.md section 3 (PLAN 5.37, 2026-12-14)

- summary.md, counts.md: the results. names.tsv maps app01-12 to A-1..4 (D6f, section 3), B-1..4 (D6,
  no section 3), C-1..4 (D6, section 3).
- appNN.review.md: the review; appNN.judge1.md, appNN.judge2.md: the two judges; appNN.judge-input.md:
  what the judges were given as CRITERIA (make-judge-input.sh: criteria.md lines 1-27, the D6 section,
  the diff from debug/base of 3b3d1bd; for A, of debug/D6f);
  appNN.calls.json and appNN.transcript.jsonl: the reviewer's calls and transcript;
  appNN.judgeK.calls.json: the judge's calls.
- analysis.tsv (analyze.mjs): the tokens of rule 4 from the transcripts, calls, what was read of
  REFERENCE.md, seconds, the Bash commands. mannwhitney.mjs, mannwhitney.txt: the test of rule 5.
- verdicts.txt: the judges' verdicts. notified.tsv, judges-notified.tsv: tokens, tool uses and ms of
  the notifications (not used for rule 4). agents.tsv, judges.tsv: the subagent ids. usage.md: the
  plan usage.
- [ABC]-N.record.json: the records of setup-review.sh (paths before the move to
  /Users/shima/Claude/review-apps-m1-review-d6s3/appNN).
- extract.mjs is S5's (as in m1-review-d4); extract-batch.sh and save-judges.sh run it.
