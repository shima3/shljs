# review: the added review round of D4 in zx on M1 (PLAN 5.37 "レビュー実験の zx の D4 の回の足し", 2026-12-15)

- summary.md, counts.md: the results. names.tsv maps app01-06 to D4-zx-1..4 and D4-shljs-1..2.
- appNN.review.md: the review; appNN.judge1.md, appNN.judge2.md: the two judges;
  appNN.judge-input.md: what the judges were given as CRITERIA (make-judge-input.sh: criteria.md lines
  1-27, the D4 section, the diff from debug/base of 9534bd2: base/zx to D4/zx, base/shljs to D4/shljs;
  byte for byte those of results/m1-review-d4zx);
  appNN.calls.json and appNN.transcript.jsonl: the reviewer's calls and transcript;
  appNN.judgeK.calls.json: the judge's calls.
- verdicts.txt: the judges' verdicts. notified.tsv, judges-notified.tsv: tokens, tool uses and ms of the
  task notifications (not the token count of rule 6; see ../tokens-recount.tsv).
  agents.tsv, judges.tsv: the subagent ids. usage.md: the plan usage.
- D4-*.record.json: the records of setup-review.sh (paths before the move to
  /Users/shima/Claude/review-apps-m1-review-d4zx-2/appNN).
- extract.mjs is S5's (as in m1-review-d4 and m1-review-d4zx); extract-batch.sh and save-judges.sh run it.
