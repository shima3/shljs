# s5-review: the review experiment on S5 (PLAN 5.37, 2026-12-13)

- summary.md, counts.md: the results.
- BRIEF.md: the procedure. names.tsv maps the neutral folder names (app01-18) to versions.
- appNN.review.md: the review; appNN.judge1.md, appNN.judge2.md: the two judges;
  appNN.judge-input.md: what the judges were given as CRITERIA; appNN.calls.json and
  appNN.transcript.jsonl: the reviewer's calls and transcript.
- verdicts.txt: the judges' verdicts in one line each. notified.tsv: tokens, tool uses and time per review.
- app19 (#168): D6 ShlJS again, in the version of #165 (see counts.md, "Rerun").
- The review folders were made with setup-review.sh (SERVER=review/server-linux.md); *.record.json are their records.
