# Stage 3 of PLAN 5.35 (ShlJS with only the sections of REFERENCE.md needed)

You run, on S9's WSL2 Ubuntu 24.04, the measurement that
`~/shljs/experiments/ai-compare/README.md`, section "Stage 3", describes.
Read that README first (the sections "One trial", "The prompt", "One
session", "Results", "Stage 2" and "Stage 3"). `~/shljs` is a clone of
shima3/shljs at main (e95fed6, after shima3/shljs#122); do not change it,
and do not run anything inside it except the scripts by their paths.
Talk to the user in Japanese. When you ask the user a question with
choices, label them a, b, c and say that a letter is an answer.

## Setup (done by S9)

- Begin every Bash command that runs a script, the tests or a trial with
  `export PATH=~/ai-compare-tools/bin:$PATH;`. Check once with
  `node --version` (v24).
- `count.py` and `finish.sh` here are those of stage 2
  (`~/ai-compare-runs/s9-stage2/`), with this folder's paths; `finish.sh`
  takes P and S names as ShlJS.

## What to do

- Work in `~/ai-compare-runs/s9-stage3/` (outside the repository).
- Run the 7 sessions one at a time, in this order:
  P34-1, P43-1, P43-2, S34-4, P34-2, P34-3, P43-3.
- For each, as "Stage 2" and "Stage 3" say, with two parts:
  1. For a P session:
     `REFERENCE_SECTIONS="1 2 4 5 6 7 8 10 11" SHLJS_VERSION=0.3.0 MODEL=<your model id> ~/shljs/experiments/ai-compare/setup-trial.sh shljs FIRST NAME`.
     For S34-4: the same without `REFERENCE_SECTIONS` (all of
     REFERENCE.md). FIRST is 3 for order 34, 4 for order 43.
  2. A new subagent with the ShlJS prompt of "The prompt" (DIR = the
     session folder's absolute path), after the line
     "This is part 1 of 2 of this session.", and nothing else.
  3. When it ends with the shown tests passing:
     `~/shljs/experiments/ai-compare/next-task.sh ORDER NAME`, then
     SendMessage to the same subagent with the prompt of part 2 of "One
     session", with "This is part 2 of 2 of this session."
  4. When it ends: `./finish.sh NAME AGENTID`.
- Same model and effort for all 7, and the same as stage 2
  (claude-opus-5-5; the effort of stage 2's running session).
- Keep the end rules of "One trial". If a session ends as "not passed"
  in part 1, write what is missing in counts.md and go on.
- `counts.md`: a row for each part of each session, with the columns of
  stage 2's `counts.md` (`~/ai-compare-runs/s9-stage2/counts.md`). Mark
  as a ShlJS-writing failure that needed a left-out section any error
  that points to a section not in the P sessions' REFERENCE.md (glob and
  section 20, say). `notes.txt`: what a subagent did against the prompt,
  and anything odd.
- `usage.md`: the 5-hour and weekly usage from `get_usage`, before the
  first session and after each session, as in stage 2. If the weekly
  usage goes past 80 %, stop and ask the user before the next session.
- Do not open a pull request. When all 7 are done, or when you stop, tell
  the user; S9 puts `~/ai-compare-runs/s9-stage3/` (without node_modules)
  into `experiments/ai-compare/results/s9-stage3/` in a pull request.
