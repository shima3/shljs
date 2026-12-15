# PLAN 5.37: 4 more zx reviews of D4 (M1, 6 reviews)

You run, on M1 (macOS, arm64), the added round of PLAN 5.37 "#### レビュー実験の
zx の D4 の回の足し": 4 more reviews of the zx version of D4 and 2 reviews of
the ShlJS version of D4 (controls), and two judges each (12 judges). The rules
were written before this run and merged in shima3/shljs#209 (2026-12-15); the
user chose to add these reviews and chose M1 for them. Read first, in the
worktree below: `docs/PLAN-ja.md`, PLAN 5.37 "#### レビュー実験の zx の D4 の回"
(its rules 3, 4, 6, 7 and its results) and "#### レビュー実験の zx の D4 の回の足し"
(the reason, rules 1 to 7, the p table of rule 5), and README.md "Review
sessions", "The prompt of a review session" (the zx prompt too) and "The prompt
of a judging session". Follow the rules exactly; if one cannot be followed,
stop and ask the user, do not change it.

The scripts are those of a worktree of main at 9534bd2:
`/Users/shima/Claude/ai-compare-runs/shljs-9534bd2/experiments/ai-compare/`.
Do not change it, and run nothing inside it but its scripts by their paths.

Talk to the user in Japanese. When you ask the user a question with choices,
label them a, b, c and say that a letter is an answer. The user may follow you
over Remote Control, so make each closing message stand on its own.

## How

Run it exactly as the zx round of D4 was run: read
`results/m1-review-d4zx/BRIEF.md` and `results/m1-review-d4zx/notes.txt` of the
worktree, and look at `results/m1-review-d4zx/review/` (its scripts,
`counts.md`, `summary.md`, `names.tsv`, `verdicts.txt`, `usage.md`) and
`results/m1-review-d4zx/tokens-recount.cjs`, and make yours the same way. That
BRIEF's steps hold here (the 6 folders, `SERVER` as an absolute path, `MODEL`
your model id, zx with ZX_INSTALL=no and the checks of the folder, ShlJS with
`SHLJS_VERSION=0.3.2`, the names `zx-1`..`zx-4`, `shljs-1`, `shljs-2`, a new
random order as `app01`..`app06`, 2 batches of 2 zx and 1 ShlJS, a new
general-purpose subagent each for the reviews and the judges, the judge input
of `review/criteria.md` unchanged with the diff from `debug/base`). What
differs:

- Make the folders in `review/` of this folder, and move the review apps to
  `/Users/shima/Claude/review-apps-m1-review-d4zx-2/`, away from this folder.
- Judges: when the two judges disagree, or either says UNSURE, do not decide it
  yourself: at the end, show the user the app name and the two judges' texts
  only (not the language), and ask FOUND or MISSED. PLAN rule 4 gives the rule
  the user decides by; you may quote it to the user with the texts.
- Test (rule 5): Fisher's exact test, one-sided (zx fewer), of zx's FOUND out
  of 8 (the 1 of 4 of `results/m1-review-d4zx` and the new 4 together) against
  the D4 round's ShlJS 7/8; beside it the two-sided p and the one-sided p
  against ShlJS 6/8. Check yours against PLAN's table and read the result as
  PLAN says, with the note that the reviews were added after seeing 1/4. Write
  the new 4 alone too (no test). Question 2 (against N) is not answered: write
  the count against N 0/8 only, with no reading. The 2 ShlJS controls are not
  in the test; write them with the earlier 1/2.
- Also (rule 6, no test): as in the zx round (tokens recounted from the
  transcripts, read amount, output, calls, rank, items, whether the review
  named the memory zx keeps of all output), beside the zx round's numbers.
- `review/summary.md`: the table of the new zx and ShlJS controls, beside the
  zx round's and M1's N and ShlJS of the D4 round, the test, and what it can
  and cannot say (PLAN).

## Usage, processes, and the end

- Read the usage with `get_usage` before the start; start only if the 5-hour
  usage is 60 % or less (PLAN) and the weekly one 80 % or less. Read it after
  each batch (`usage.md`). If the weekly usage passes 80 % or the 5-hour one
  90 %, stop and ask the user. Expect about 18 points of the 5-hour usage in
  all (PLAN).
- `notes.txt`: anything odd.
- Stop only the processes you started, by their PID (there should be none: the
  reviewers only read). Never `pkill`.
- Do not open a pull request, and do not push. When you are done, or when you
  stop, tell the user; M1's main session puts this folder (with the review
  folders' records) into `experiments/ai-compare/results/m1-review-d4zx-2/` in
  a pull request.
