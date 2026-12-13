# review: M1's 8 reviews of the D4 round (PLAN 5.37 "レビュー実験の D4 の回", 2026-12-14)

- summary.md, counts.md: the results. names.tsv maps app01-08 to D4-n-1..4 and D4-shljs-1..4.
- appNN.review.md: the review; appNN.judge1.md, appNN.judge2.md: the two judges;
  appNN.judge-input.md: what the judges were given as CRITERIA (make-judge-input.sh: criteria.md lines
  1-27, the D4 section, the diff from debug/base of 2b704c1);
  appNN.calls.json and appNN.transcript.jsonl: the reviewer's calls and transcript;
  appNN.judgeK.calls.json: the judge's calls.
- verdicts.txt: the judges' verdicts. notified.tsv, judges-notified.tsv: tokens, tool uses and ms.
  agents.tsv, judges.tsv: the subagent ids. usage.md: the plan usage.
- D4-*.record.json: the records of setup-review.sh (paths before the move to
  /Users/shima/Claude/review-apps-m1-review-d4/appNN).
- extract.mjs is S5's (as in m1-review); extract-batch.sh and save-judges.sh run it.
