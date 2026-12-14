# s9-review-d4: the D4 round of the review experiment, S9's half (PLAN 5.37, 2026-12-14)

- summary.md, counts.md: the results (M1's half is results/m1-review-d4; the test of rule 5 on the 16
  together is made later by S9's main session).
- BRIEF.md: the procedure. names.tsv maps the neutral folder names (app01-08) to D4-WAY-K.
- appNN.review.md: the review; appNN.judge1.md, appNN.judge2.md: the two judges;
  appNN.judge-input.md: what the judges were given as CRITERIA (make-judge-input.sh): criteria.md's
  general rules and D4 section, and the diff of D4 from `debug/control`, which is `debug/base`
  with the header of the others (as round 2);
  appNN.calls.json and appNN.transcript.jsonl: the reviewer's calls and transcript;
  appNN.judgeK.calls.json: the judge's calls.
- verdicts.txt: the judges' verdicts in one line each. notified.tsv: tokens (`subagent_tokens` of the
  task notification), tool uses and ms per review. agents.tsv, judges.tsv: the subagent ids.
  notes.txt: what the runner did, in order, with the times. runner.log: the runner's own stream.
- The review folders were made with setup-review.sh of 2b704c1 (SERVER=review/server-linux.md,
  SHLJS_VERSION=0.3.2, MODEL=claude-opus-5-5) in this folder, then moved to
  /home/shima/review-apps-s9/appNN; *.record.json are their records (the paths there are the first
  ones; node v24.23.0, shljs 0.3.2 from npm, Linux 6.6.87.2-microsoft-standard-WSL2).
- The runner was a `claude -p` session (Claude Code CLI 2.1.346, claude-opus-5-5) in WSL 2 Ubuntu on
  S9, started by S9's main session, not a desktop session. Reviewers and judges were its subagents
  (general-purpose, same model, default effort).
- extract.mjs is S5's; extract-batch.sh and save-judges.sh run it; sub.sh prints the subagents folder
  of the runner's session. make-judge-input.sh was given with the run, and changed by the runner to
  take lines 1-27 of criteria.md (1-26 before; see notes.txt).
- usage.md: the plan usage, read by S9's main session before and after the run.
- Against rule 4: the diff in the judge input is from `debug/control`, not `debug/base`, through
  S9's brief (counts.md, the end).
