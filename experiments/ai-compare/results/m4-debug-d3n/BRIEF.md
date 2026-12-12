# PLAN 5.37: D3 of N widened, 3 sessions (M4)

You run, on M4 (macOS, arm64), 3 debugging sessions of PLAN 5.37 with the
D3 of N widened by shima3/shljs#140 (the `error` listener of zip, and of
tail and grep of the log, are gone too, as in D3 of ShlJS). They are
compared with the 3 sessions of D3 of ShlJS of shima3/shljs#137
(`experiments/ai-compare/results/m4-debug`), which were run the same way;
so run them exactly as that folder's `BRIEF.md` says, with the changes
below. Read that BRIEF.md, and the README sections it names, first.
`/Users/shima/Claude/shljs` is the clone of shima3/shljs at main (13af2bd
or later); do not change it, and do not run anything inside it except the
scripts by their paths. Talk to the user in Japanese. When you ask the
user a question with choices, label them a, b, c and say that a letter is
an answer.

## Changes from results/m4-debug/BRIEF.md

- Work in `/Users/shima/ai-compare-runs/m4-debug-d3n/` (this folder).
- Run 3 sessions, one at a time: D3-n-1, D3-n-2, D3-n-3.
- The setup command, with the grep of the subagents' Bash given as it is
  (in #137 the runner's `$(grep --version)` gave BSD grep from the third
  session on, while the subagents' Bash ran ugrep):
  `MODEL=<your model id> GREP_OF_BASH="ugrep 7.8.4 aarch64-apple-macosx +neon/AArch64; -P:pcre2jit; -z:zlib,bzip2,zstd,brotli,7z,tar/pax/cpio/zip" /Users/shima/Claude/shljs/experiments/ai-compare/setup-debug.sh D3 n /Users/shima/ai-compare-runs/m4-debug-d3n/NAME`
- Same model (claude-opus-5-5), a new general-purpose subagent with only
  the N prompt of README "The prompt of a debugging session", default
  effort. This session runs in auto mode, as the runner of #137 did.
- After each: `./finish.sh NAME AGENTID`, `NAME.result.md`, a row in
  `counts.md` with the same columns as results/m4-debug/counts.md.
  PARTLY FIXED can now come out (#140): when it does, write which tests
  are left failing.
- At the end, add to `counts.md` a summary: FIXED / PARTLY FIXED / NOT
  FIXED of the 3, and, for the FIXED ones, the means of the same columns
  as the step 2 table of results/m4-debug/counts.md, next to the D3 shljs
  row of that table.
- `usage.md` and `notes.txt` as before. Do not open a pull request, and
  do not push; M4 puts this folder (without node_modules) into
  `experiments/ai-compare/results/m4-debug-d3n/`.
