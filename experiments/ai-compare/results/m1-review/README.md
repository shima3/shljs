# m1-review: the review experiment, round 2, on M1 (PLAN 5.37, 2026-12-13)

- summary.md, counts.md: the results (beside S5's round 1, results/s5-review).
- BRIEF.md: the procedure. names.tsv maps the neutral folder names (app01-18) to versions.
- appNN.review.md: the review; appNN.judge1.md, appNN.judge2.md: the two judges;
  appNN.judge-input.md: what the judges were given as CRITERIA (make-judge-input.sh);
  appNN.calls.json and appNN.transcript.jsonl: the reviewer's calls and transcript;
  appNN.judgeK.calls.json: the judge's calls.
- verdicts.txt: the judges' verdicts in one line each. notified.tsv: tokens, tool uses and ms per review.
  agents.tsv, judges.tsv: the subagent ids. usage.md: the plan usage.
- The review folders were made with setup-review.sh of 620c9c8 (SERVER=review/server-linux.md,
  SHLJS_VERSION=0.3.1) in this folder, then moved to /Users/shima/review-apps-m1/appNN;
  *.record.json are their records (the paths there are the first ones).
- extract.mjs is S5's; extract-batch.sh and save-judges.sh run it.
