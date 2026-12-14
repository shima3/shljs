# PLAN 5.37: the D4 round of the review experiment, S9's half (8 reviews)

You run, on S9 (WSL 2 Ubuntu on Windows), S9's half of "レビュー実験の D4 の
回" of PLAN 5.37: D4 in N 4 times and in ShlJS 4 times, 8 reviews and 16
judges. The rules were fixed before any run (shima3/shljs#193, merged as
2b704c1); follow them, and change nothing of them. Read first, in the
worktree of main at 2b704c1,
`/home/shima/ai-compare-runs/shljs-2b704c1/`:

- `docs/PLAN-ja.md`, the section "レビュー実験の D4 の回" (rules 1-8);
- `experiments/ai-compare/README.md`, "Review sessions", "The prompt of a
  review session" and "The prompt of a judging session";
- `experiments/ai-compare/results/m1-review/` (round 2, on M1): BRIEF.md,
  README.md, counts.md, summary.md, names.tsv, verdicts.txt,
  notified.tsv, an `appNN.judge-input.md`. Make your files the same way.

Do not change the worktree. You run with no user to ask: `claude -p`,
started from S9's main session. Write everything in English, in this
folder `/home/shima/ai-compare-runs/s9-review-d4/` (the run folder).

## Steps

1. Make the 8 folders in the run folder with the worktree's
   `experiments/ai-compare/setup-review.sh`:
   `SERVER=review/server-linux.md SHLJS_VERSION=0.3.2 MODEL=claude-opus-5-5 ./setup-review.sh D4 n|shljs /home/shima/ai-compare-runs/s9-review-d4/D4-WAY-K`
   (run from the worktree's `experiments/ai-compare`; WAY n or shljs, K 1
   to 4). Then give them the names `app01` to `app08` in a random order
   (use `shuf`), move them to `/home/shima/review-apps-s9/appNN`, away
   from the run folder, and write `names.tsv` (appNN, TAB, D4-WAY-K).
   Keep the `*.record.json` in the run folder. Check that each folder has
   `TASKS.md` with "any other reason" once and "# The server" once, and
   that the ShlJS ones have `REFERENCE.md` and no `node_modules`.
2. Reviews: a new general-purpose subagent each (Agent tool), your model,
   default effort, with only the prompt of README for its way, DIR =
   `/home/shima/review-apps-s9/appNN`, "tasks 1 to 4". Two batches of 4
   in parallel (they only read). Write `agents.tsv` (appNN, TAB, agent
   id) and `notified.tsv` (appNN, TAB, total tokens, TAB, tool uses, TAB,
   ms) from each task notification.
3. After each batch: `./extract-batch.sh appNN...` writes
   `appNN.review.md`, `appNN.calls.json` and `appNN.transcript.jsonl` (the
   transcripts are in the subagents folder that `./sub.sh` prints). Any
   tool call that is not a read (`other` in the output, and Bash commands
   that are not cat/ls/grep/head/sed -n/wc/find and the like) goes in
   `counts.md` "against the prompt"; it is not removed from the counts
   (rule 7). A read of anything under `node_modules` or outside DIR goes
   there too (rule 8: no folder has node_modules, so expect none).
4. Judges: `./make-judge-input.sh n|shljs appNN.judge-input.md` for
   each. Then two new general-purpose subagents per review, one after the
   other (judge1 of all 8, then judge2 of all 8; judges of different apps
   may run in parallel), each with only the judging prompt of README
   (without the control sentence) and the three paths: REVIEW =
   `appNN.review.md`, FILE = the reviewed file in
   `/home/shima/review-apps-s9/appNN/`, CRITERIA = `appNN.judge-input.md`.
   Write `judges.tsv` (appNN, TAB, judgeK, TAB, agent id) and run
   `./save-judges.sh judgeK appNN...`. Put each verdict in one line of
   `verdicts.txt` as round 2's.
5. Results, as round 2's but for D4 only:
   - `counts.md`: per app (with its way and K): the two verdicts, item /
     items; FOUND for N out of 4 and for ShlJS out of 4; the judges'
     agreement; calls against the prompt.
   - `summary.md`: the table; disagreements and UNSURE listed for the
     user, by app name and the judges' words only (rule 4: the user
     decides them later; do not decide them yourself, and count them
     as "undecided" for now); FOUND per way with and without them;
     the ranks, items and tokens (rule 6, no test); and Fisher's exact
     test on S9's 8 alone only as an aside: the test of rule 5 is on the
     16 of M1 and S9 together, made later by S9's main session.
   - `README.md` of the folder as round 2's. Say that the runner was a
     `claude -p` session (Claude Code CLI 2.1.346, claude-opus-5-5) in
     WSL 2 Ubuntu, started by S9's main session, not a desktop session,
     and that the diff in the judge input is from `debug/control`, which
     is `debug/base` with another header (as round 2).
6. `notes.txt`: what you did, in order, with the times, and anything that
   went wrong. A subagent that gives no answer is not run again and not
   counted (rule 7); write it there.

## Limits

- Stop only processes you started, by their PID (there should be none).
- Do not open a pull request, do not push, do not commit, and change
  nothing outside the run folder and `/home/shima/review-apps-s9/`.
- Do not read the user's settings or anything under `~/.claude` but the
  subagents folder of your own session.
- When you are done, end with a short report in Japanese: the 8 verdicts
  by app name and way, what the user must decide, and anything that went
  wrong. S9's main session puts this folder into the repository.
