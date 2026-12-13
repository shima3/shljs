# review: the D9 on base13 reviews on M1 (PLAN 5.37, #189, 2026-12-14)

- summary.md, counts.md: the results. names.tsv maps app01/app02 to the versions.
- appNN.review.md: the review; appNN.judge1.md, appNN.judge2.md: the two judges;
  appNN.judge-input.md: what the judges were given as CRITERIA (make-judge-input.sh, results/m1-d9b's
  with the paths of 46994f9 and the diff from debug/base13: criteria.md lines 1-27, the D9 section,
  the diff); appNN.calls.json and appNN.transcript.jsonl: the reviewer's calls and transcript;
  appNN.judgeK.calls.json: the judge's calls.
- verdicts.txt: the judges' verdicts. notified.tsv, judges-notified.tsv: tokens, tool uses and ms.
  agents.tsv, judges.tsv: the subagent ids.
- D9-*.record.json: the records of setup-review.sh (the paths there are the first ones, before the
  move to /Users/shima/Claude/review-apps-m1-d9c/appNN).
- extract.mjs is S5's (as in m1-review).
