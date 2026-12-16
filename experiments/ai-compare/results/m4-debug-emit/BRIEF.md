# PLAN 5.37: the D4 round with the emitted JavaScript, 5 sessions (M4)

You run, on M4 (macOS, arm64), the round of PLAN 5.37 "デバッグの D4 で、
REFERENCE.md の代わりに変換した JavaScript を渡す回" (shima3/shljs#157, #220):
4 sessions of D4 in ShlJS with `server.emit.js` and no REFERENCE.md, and 1
control (D4 in ShlJS as in stage 2). Read that PLAN section in
`/Users/shima/Claude/shljs/docs/PLAN-ja.md` first (its rules 1 to 6 are what
you follow), then `results/m4-debug-r4/BRIEF.md` and `results/m4-debug/BRIEF.md`
under `/Users/shima/Claude/shljs/experiments/ai-compare/`, and the README
sections they name, with "The prompt of a debugging session" (which now has
the prompt for the emitted JavaScript). Run the sessions exactly as round 4
was run, with the changes below. `/Users/shima/Claude/shljs` is the clone of
shima3/shljs at main (c4a201a or later); do not change it, and do not run
anything inside it except the scripts by their paths. Talk to the user in
Japanese. When you ask the user a question with choices, label them a, b, c
and say that a letter is an answer.

## Changes from round 4

- Work in `/Users/shima/ai-compare-runs/m4-debug-emit/` (this folder).
  Copy `results/m4-debug-r4/finish.sh` here, change its folder to this one,
  and make it take `server.shljs` for names with `-emit-` too.
- 5 sessions, one at a time, in this order: D4-emit-1, D4-emit-2,
  D4-shljs-5, D4-emit-3, D4-emit-4.
- Setup (ShlJS 0.3.0, as stage 2):
  - D4-emit-k: `MODEL=<your model id> SHLJS_VERSION=0.3.0 EMIT=yes GREP_OF_BASH="<first line of grep --version in your Bash>" /Users/shima/Claude/shljs/experiments/ai-compare/setup-debug.sh D4 shljs /Users/shima/ai-compare-runs/m4-debug-emit/D4-emit-k`
  - D4-shljs-5: the same without `EMIT=yes`.
- Prompt: D4-emit-k gets the README prompt for ShlJS with the emitted
  JavaScript; D4-shljs-5 the usual ShlJS prompt. DIR = the session folder's
  absolute path. A new general-purpose subagent, same model
  (claude-opus-5-5), default effort, nothing but the prompt. This session
  runs in auto mode.
- Usage: read `get_usage` before starting; start only if the 5-hour usage
  is 70 % or less and the weekly 80 % or less. Read it after each session
  (`usage.md`); stop and ask the user if the 5-hour goes past 90 % or the
  weekly past 80 %.
- After each: `./finish.sh NAME AGENTID`, `NAME.result.md`, a row in
  `counts.md` with the columns of `results/m4-debug-r4/counts.md`, plus,
  for D4-emit-k, the columns of the PLAN section's rule 5: when it read
  `server.emit.js` (the response), whether it ran `--emit` itself, whether
  it read the runtime in node_modules (against the prompt; kept in the
  counts), where it learned that `__shljs.run` throws on a failure
  (guessed / read the runtime / ran and saw), and reruns from ShlJS syntax
  mistakes. If the Agent tool returns at once and runs in the background,
  take total_tokens and duration from its task notification.
- At the end, add to `counts.md` the summary of the PLAN section's rule 4:
  FIXED of the 4 emit sessions and of the control, beside M4's stage 2 D4
  (N 0/4, ShlJS 3/4); the token means (total and output / input / cache
  creation / cache read), all sessions and FIXED only, beside M4's stage-2
  D4 ShlJS (69,581; cache creation 38,547) and N (61,126; 30,281); for any
  not FIXED, which shape of result 13, 3 it is nearer. Put the byte sizes
  of `server.shljs` and `server.emit.js` in `notes.txt`.
- Stop the processes you or the subagents started, by their PID only.
- Do not open a pull request, and do not push. When done, tell the user;
  M4 puts this folder (without node_modules) into
  `experiments/ai-compare/results/m4-debug-emit/`.
