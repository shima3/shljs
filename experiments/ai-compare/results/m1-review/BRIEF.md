# PLAN 5.37: the review experiment, second round, 18 reviews (M1)

You run, on M1 (macOS, arm64), the second round of the review experiment
of PLAN 5.37 ("レビュー実験"): D1 to D8 and the control, in N and ShlJS,
once each, 18 reviews and 36 judges. The user chose (2026-12-13) to run
it before more debugging, and on M1. Do it as S5 did the first round:
read `/Users/shima/ai-compare-runs/shljs-620c9c8/experiments/ai-compare/results/s5-review/BRIEF.md`,
and README.md "Review sessions", "The prompt of a review session" and
"The prompt of a judging session" of the same worktree, and follow them
with the changes below. Look at S5's files there (`appNN.judge-input.md`,
`counts.md`, `summary.md`, `names.tsv`, `verdicts.txt`, `notified.tsv`,
`usage.md`) to make yours the same way.

Talk to the user in Japanese. When you ask the user a question with
choices, label them a, b, c and say that a letter is an answer. The user
may follow you over Remote Control, so make each closing message stand on
its own.

## What differs from S5's round

- The scripts are those of a worktree of main at 620c9c8:
  `/Users/shima/ai-compare-runs/shljs-620c9c8/experiments/ai-compare/`.
  Use its `setup-review.sh` and `review/criteria.md`; do not change the
  worktree. Since #174, task 1 in TASKS.md has one more sentence (a
  failure of ImageMagick for any other reason: still 201,
  `"thumbnail": false`, one line on the standard error), so D7's silent
  `catch {}` is against the task; and D6 ShlJS is the version of #172
  (a Writable that stops grep when the client goes away).
- ShlJS 0.3.1 (published 2026-12-13): `SHLJS_VERSION=0.3.1`. The server
  note is the same: `SERVER=review/server-linux.md`. Set `MODEL` to your
  model id.
- Make the 18 folders in `/Users/shima/ai-compare-runs/m1-review/` (this
  folder), then rename them `app01` to `app18` in a new shuffled order
  (not S5's) and move them to `/Users/shima/review-apps-m1/`, away from
  this folder; `names.tsv` maps them. Check that each folder has
  `TASKS.md` with "any other reason" once and "# The server" once.
- Reviews: a new general-purpose subagent each, your model, default
  effort, with only the prompt of README (DIR = the folder's path). They
  may run in parallel batches, as S5's did (they only read).
- After each review, check its transcript: any tool call that is not a
  read goes in `counts.md` "against the prompt", as S5's.
- Judges: as S5's, two new subagents per review, one after the other,
  each with only the judging prompt and `NAME.judge-input.md` made as
  S5's (the criterion of the version with the general rules and the diff;
  for the control, all eight). Use the same base of the diff as S5's
  files show.
- Usage: read it with `get_usage` before the start; start only if the
  5-hour usage is 60 % or less and the weekly one 80 % or less. Read it
  after each batch (`usage.md`). If the weekly usage passes 80 % or the
  5-hour one 90 %, stop and ask the user. The first round took about 55
  points of the 5-hour usage.
- Stop only processes you started, by their PID (there should be none:
  the reviewers only read).
- At the end, `summary.md`: FOUND for each version and way, beside S5's
  round; the judges' agreement; UNSURE and disagreements for the user;
  items and tokens. Count D7 apart from the first round (its task text
  changed), and say what the two rounds together show, without claiming
  more than two runs a cell can show. Note that the machine and the
  runner differ from S5's round.
- Do not open a pull request, and do not push. When you are done, or
  when you stop, tell the user; M1's main session puts this folder (and
  the review folders' records) into the repository.
