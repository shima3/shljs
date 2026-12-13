# PLAN 5.37: the review experiment, 18 reviews (S5)

S5 runs, on S5 (Windows 11; the server of the reviews is its WSL 2,
Ubuntu 26.04), the review experiment of PLAN 5.37 ("レビュー実験"):
D1 to D8 and the control, in N and ShlJS, once each, 18 reviews (the
user's choice, 2026-12-13: "a"). The runner is S5's Claude Code session
in the desktop app (claude-opus-5-5), which also wrote the criteria and
the prompts (shima3/shljs#163).

- Folders: made on WSL 2 by `setup-review.sh` of main (0cbbb86 or later),
  `SHLJS_VERSION=0.3.0`, `SERVER=review/server-linux.md`, into this folder
  (`C:\Users\shima\ai-compare-runs\s5-review`, `/mnt/c/...` in WSL).
- Reviews: a new general-purpose subagent each, the same model, default
  effort, with only the prompt of README "The prompt of a review session"
  (DIR = the folder's Windows path). They run in parallel batches, since
  they only read and cannot disturb each other.
- After each: the answer is `NAME.review.md`; total_tokens, tool uses and
  duration from the task notification in `counts.md`; the transcript is
  copied as `NAME.transcript.jsonl` and checked: any tool call that is not
  a read (Read, Glob, Grep, or a Bash command that only reads files) is
  written in `counts.md` "against the prompt".
- Judges: two new general-purpose subagents per review, the same model,
  one after the other, each with the prompt of README "The prompt of a
  judging session" and a file `NAME.judge-input.md` (the criterion of the
  version, with the general rules and the diff from base; for the
  control, all eight). Their answers are `NAME.judge1.md` and
  `NAME.judge2.md`. Neither is told of the other, of the hypothesis or of
  the transcript.
- Usage: read before the start (5-hour 15 %, weekly 67 % then reset) and
  after each batch, in `usage.md`. Stop and ask the user if the weekly
  usage passes 80 % or the 5-hour one 90 %.
- Stop only the processes this runner started, by their PID.
- At the end: `summary.md` (FOUND of each version and way, agreement of the
  judges, UNSURE and disagreements for the user, items and tokens), then a
  pull request with this folder in `experiments/ai-compare/results/s5-review`.
- Neutral names: a folder named like `D4-n` or `control-n` could tell the
  reviewer something, so the 18 folders were renamed `app01` to `app18` in
  a shuffled order and moved to `C:\Users\shima\review-apps` (away from
  this folder); `names.tsv` maps them. The records keep the first paths.
