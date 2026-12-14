# PLAN 5.37: the review round of D6 and REFERENCE.md 3 (M1, 12 reviews)

You run, on M1 (macOS, arm64), the review round of D6 and REFERENCE.md
section 3 of PLAN 5.37: 12 reviews of ShlJS only, 4 each of A, B and C,
and two judges each (24 judges). The rules were written before any run
and merged in shima3/shljs#197; D6f was made in #198 (2026-12-14). The
user chose this round and chose M1 for it. Read first, in the worktree
below: `docs/PLAN-ja.md`, PLAN 5.37 "#### レビュー実験の D6 と
REFERENCE.md 3 節の回" (the versions A, B, C, D6f, how it was made, and
rules 1 to 7), and README.md "Review sessions", "The prompt of a review
session", "The prompt of a judging session" and "D6f". Follow the rules
exactly; if one cannot be followed, stop and ask the user, do not change
it.

The scripts are those of a worktree of main at 3b3d1bd:
`/Users/shima/Claude/ai-compare-runs/shljs-3b3d1bd/experiments/ai-compare/`.
Do not change it, and run nothing inside it but its scripts by their
paths.

Talk to the user in Japanese. When you ask the user a question with
choices, label them a, b, c and say that a letter is an answer. The user
may follow you over Remote Control, so make each closing message stand on
its own.

## How

Run it as M1's D4 round was run: read
`results/m1-review-d4/BRIEF.md` and `results/m1-review-d4/notes.txt` of
the worktree, and look at `results/m1-review-d4/review/` (its scripts,
`counts.md`, `summary.md`, `names.tsv`, `verdicts.txt`, `usage.md`) to
make yours the same way. What differs:

- The 12 folders, all ShlJS (`way` shljs), made with `setup-review.sh`
  with `SHLJS_VERSION=0.3.2`,
  `SERVER=<absolute path of the worktree>/experiments/ai-compare/review/server-linux.md`,
  `MODEL` your model id:
  - A: version `D6f`, `REFERENCE_SECTIONS="1 2 3 4 5 6 7 8 10 11"`
  - B: version `D6`, `REFERENCE_SECTIONS` left at its default
  - C: version `D6`, `REFERENCE_SECTIONS="1 2 3 4 5 6 7 8 10 11"`
  Name them `A-1`..`A-4`, `B-1`.., `C-1`.. while you make them; check
  each record's `bug` and `reference_sections`, and that REFERENCE.md has
  "## 3. Command functions" in A and C and not in B.
- Make them in `review/` of this folder, rename them `app01` to `app12`
  in a random order, and move them to
  `/Users/shima/Claude/review-apps-m1-review-d6s3/`, away from this
  folder; `review/names.tsv` maps them. Check that each `TASKS.md` has
  "any other reason" once and "# The server" once.
- Order and batches (rule 2): make 4 batches of 3 reviews, each with one
  A, one B and one C. Which reviews go in a batch, and the order of the
  batches, follow the app numbers: go through app01..app12 and put each
  review in the first batch that has no review of its version yet. Run
  the 3 of a batch in parallel; start a batch when the one before has
  ended. Write the batches in `notes.txt`.
- Reviews: a new general-purpose subagent each, your model, default
  effort, only the prompt of README (DIR = the folder's path). Check each
  transcript: a tool call that is not a read goes in `review/counts.md`
  "against the prompt"; a read of `node_modules` is written too (rule 7).
  A review that stops without an answer is run again in a new folder and
  not counted; write it in `notes.txt`.
- Judges (rule 3): two new subagents per review, one after the other, each
  started after its review has ended, each with only the judging prompt
  and `appNN.judge-input.md`: D6's criterion of `review/criteria.md` with
  the general rules, and the diff from `debug/base` (for A, the diff of
  `debug/D6f/shljs/server.shljs` from base). When the two judges disagree,
  or either says UNSURE, do not decide it yourself: at the end, show the
  user the app name and the two judges' texts only, and ask FOUND or
  MISSED.
- Tokens (rule 4): from each review's transcript, count each assistant
  message once by its id, and add its usage's `output_tokens`,
  `input_tokens`, `cache_creation_input_tokens` and
  `cache_read_input_tokens`. Write the sum and the four apart for each
  review in `review/counts.md`. Do not use the numbers of the
  notification.
- Test (rule 5): Mann–Whitney U, exact, two-sided, on the token sums of A
  and B (4 and 4); the same p for A–C and C–B beside it, only to add; and
  the p of the output tokens alone for the three pairs. Ties take the mean
  rank. Write how you computed it (a short script in `review/`).
- Also (rule 6, no test): FOUND, the rank of the item that found it, the
  number of items, the number of tool calls, which files each review read
  (REFERENCE.md or not, and how much of section 3), and the time.
- `review/summary.md`: the table of A, B and C with the above, the test,
  and what it can and cannot say. Read PLAN's note on what A and C differ
  in (three things) and on "> ${res}" of section 6 before you write it.

## Usage, processes, and the end

- Read the usage with `get_usage` before the start; start only if the
  5-hour usage is 40 % or less (PLAN) and the weekly one 80 % or less.
  Read it after each batch (`usage.md`). If the weekly usage passes 80 %
  or the 5-hour one 90 %, stop and ask the user. Expect about 50 points
  of the 5-hour usage in all (PLAN).
- `notes.txt`: anything odd.
- Stop only the processes you started, by their PID (there should be
  none: the reviewers only read). Never `pkill`.
- Do not open a pull request, and do not push. When you are done, or
  when you stop, tell the user; M1's main session puts this folder (with
  the review folders' records) into
  `experiments/ai-compare/results/m1-review-d6s3/` in a pull request.
