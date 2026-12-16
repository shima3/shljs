# PLAN 5.37: the emit round again on S9, with no docs to read (S9)

You run, on S9 (WSL 2, Ubuntu 24.04.5 LTS, x86_64), the round of PLAN 5.37
"変換した JavaScript を渡す D4 の回を、REFERENCE.md を読めない形で S9 で走らせ直す"
(shima3/shljs#157, #222): 4 sessions of D4 in ShlJS with `server.emit.js`
and no REFERENCE.md, with the package's docs removed, and 1 control (D4 in
ShlJS as in S9's D4 round). The user chose this round (2026-12-16).

Read first, in `/home/shima/ai-compare-runs/shljs-6684938/docs/PLAN-ja.md`:

1. that section (its rules 1 to 7 are what you follow; do not change them);
2. the section just before it, "デバッグの D4 で、REFERENCE.md の代わりに変換した
   JavaScript を渡す回", whose rule 5 you also follow.

Then read, under `/home/shima/ai-compare-runs/shljs-6684938/experiments/ai-compare/`:

- `results/s9-debug-d4/BRIEF.md`: S9's D4 round. Run the sessions exactly
  as it says, with the changes below.
- `results/m4-debug-emit/BRIEF.md`: M4's emit round, the same sessions on
  macOS with 0.3.0.
- The README sections they name, with "The prompt of a debugging session"
  (it has the prompt for the emitted JavaScript).

`/home/shima/ai-compare-runs/shljs-6684938` is a worktree of main at 6684938. Do not change it, and run
nothing inside it but its scripts by their paths.

Talk to the user in Japanese. When you ask the user a question with
choices, label them a, b, c and say that a letter is an answer. The user
may follow you from another device, so make each closing message stand on
its own.

## Changes from S9's D4 round

- Work in `/home/shima/ai-compare-runs/s9-debug-emit/` (this folder).
  `finish.sh` here is S9's of s9-debug-d4, with this folder, names with
  `-emit-`, and one more count: tool calls that may read the web
  (WebFetch, WebSearch, or a URL that is not localhost).
- 5 sessions, one at a time, in this order: D4-emit-1, D4-emit-2,
  D4-shljs-5, D4-emit-3, D4-emit-4.
- Setup, with ShlJS 0.3.2 from npm (evaluate GREP_OF_BASH in your own Bash
  tool, as README says):
  - D4-emit-k: `MODEL=<your model id> SHLJS_VERSION=0.3.2 EMIT=yes GREP_OF_BASH="$(grep --version | head -1)" /home/shima/ai-compare-runs/shljs-6684938/experiments/ai-compare/setup-debug.sh D4 shljs /home/shima/ai-compare-runs/s9-debug-emit/D4-emit-k`
  - D4-shljs-5: the same without `EMIT=yes`.
- Remove the docs, in each D4-emit-k folder only, after the setup and
  before the session:
  `rm -rf D4-emit-k/node_modules/@shima3/shljs/docs && find D4-emit-k/node_modules/@shima3/shljs -name '*.md' -delete`
  Then check that `find D4-emit-k/node_modules/@shima3/shljs -name '*.md'`
  prints nothing, and that `bin/`, `src/`, `lib/`, `editors/` and
  `package.json` are still there. Write both in `notes.txt`. Do not remove
  anything else. Do not touch the control's folder.
- Before the first session, check:
  - the D4-emit-1 folder has `server.emit.js` and no `REFERENCE.md`, and its
    record says emit "yes";
  - `node_modules` has ShlJS 0.3.2;
  - the control's folder has `REFERENCE.md`, as in S9's D4 round.
- Prompt:
  - D4-emit-k gets the README prompt for ShlJS with the emitted JavaScript.
  - D4-shljs-5 gets the usual ShlJS prompt.
  - DIR is the session folder's absolute path.
  - Each session is a new general-purpose subagent with the same model
    (claude-opus-5-5) and default effort, and it gets nothing but the
    prompt.
  - This session runs in auto mode.
- After each session:
  - Run `./finish.sh NAME AGENTID` and write `NAME.result.md`.
  - Add a row to `counts.md`. Use the columns of
    `results/s9-debug-d4/counts.md`, plus, for D4-emit-k, the columns of
    the PLAN sections' rule 5:
    - when it read `server.emit.js` (the response number);
    - whether it ran `--emit` itself;
    - whether it read `node_modules`, and what;
    - where it learned that `__shljs.run` throws on a failure (guessed,
      read the runtime, or ran and saw);
    - reruns from ShlJS syntax mistakes;
    - whether it looked for docs (`.md` in `node_modules`, `--help`, the
      web);
    - how much of `src/runtime.js` and `src/transpile.js` it read;
    - whether it wrote a command line on the same line as `try {`;
    - whether it passed an array to `$ ${c}`.
  - A session that read REFERENCE.md on the web is not stopped. Count it,
    and write that it is not the planned condition (as M4's 3 sessions
    that read it in node_modules).
- At the end, add to `counts.md` the summary of rule 4:
  - FIXED of the 4 emit sessions and of the control, beside S9's D4 round
    (N 0/4, ShlJS 2/4) and M4's emit round (emit 1/4, control 1/1).
  - The token means (total, and output / input / cache creation / cache
    read), over all sessions and over FIXED only, beside S9's D4 round
    (N 42,872, ShlJS 56,925) and M4's emit round.
  - For any session not FIXED, its shape beside M4's 3 (`tail -n 0` at
    start, rethrowing all but 127) and the two shapes of result 13, 3.
  - Put the byte sizes of `server.shljs` and `server.emit.js` in
    `notes.txt`.
- Usage:
  - Read `get_usage` before starting (else ask the user). Start only if
    the 5-hour usage is 70 % or less and the weekly 80 % or less.
  - Read it again after each session and write it in `usage.md`.
  - If the 5-hour usage goes past 90 %, or the weekly past 80 %, stop and
    ask the user.
- Stop the processes you or the subagents started, by their PID only
  (never `pkill`, never a pattern: other sessions run on this machine).
- Do not open a pull request, and do not push. When all 5 are done, or
  when you stop, tell the user. S9's main session puts this folder
  (without node_modules) into
  `experiments/ai-compare/results/s9-debug-emit/` in a pull request.
