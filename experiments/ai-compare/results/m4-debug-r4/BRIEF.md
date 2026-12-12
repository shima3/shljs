# PLAN 5.37: one more round, 8 sessions (M4)

You run, on M4 (macOS, arm64), the 4th round of the debugging sessions of
PLAN 5.37 (shima3/shljs#148: "M4 と S5 で 1 巡ずつ足す"): D1 to D4 in N and
ShlJS once each, 8 sessions. They are added to the 24 of shima3/shljs#137
(`experiments/ai-compare/results/m4-debug`) and the 3 of D3 of N widened of
#141 (`results/m4-debug-d3n`), which were run the same way; so run them
exactly as `results/m4-debug/BRIEF.md` says, with the changes below. Read
that BRIEF.md, the README sections it names, and PLAN 5.37's bullet "M4 と
S5 で 1 巡ずつ足す" first. `/Users/shima/Claude/shljs` is the clone of
shima3/shljs at main (1539b2f or later); do not change it, and do not run
anything inside it except the scripts by their paths. Talk to the user in
Japanese. When you ask the user a question with choices, label them a, b,
c and say that a letter is an answer.

## Changes from results/m4-debug/BRIEF.md

- Work in `/Users/shima/ai-compare-runs/m4-debug-r4/` (this folder).
- Run 8 sessions, one at a time, in this order (round 4 of ABBA, as round
  2): D1-n-4, D1-shljs-4, D2-shljs-4, D2-n-4, D3-n-4, D3-shljs-4,
  D4-shljs-4, D4-n-4.
- Before starting, read the usage with `get_usage`: start only if the
  5-hour usage is 70 % or less and the weekly one 80 % or less. Read it
  again before and after each session (usage.md), and stop as in
  results/m4-debug/BRIEF.md.
- The setup command, with ShlJS 0.3.0 (as the 24) and the grep of the
  subagents' Bash given as it is:
  `MODEL=<your model id> SHLJS_VERSION=0.3.0 GREP_OF_BASH="ugrep 7.8.4 aarch64-apple-macosx +neon/AArch64; -P:pcre2jit; -z:zlib,bzip2,zstd,brotli,7z,tar/pax/cpio/zip" /Users/shima/Claude/shljs/experiments/ai-compare/setup-debug.sh Dk n|shljs /Users/shima/ai-compare-runs/m4-debug-r4/NAME`
  D3 of N is the widened one (#140), as in #141.
- Same model (claude-opus-5-5), a new general-purpose subagent with only
  the prompt of README "The prompt of a debugging session" (N or ShlJS),
  default effort. This session runs in auto mode, as the runners of #137
  and #141 did.
- After each: `./finish.sh NAME AGENTID`, `NAME.result.md`, a row in
  `counts.md` with the same columns as results/m4-debug/counts.md. If the
  Agent tool returns at once and the subagent runs in the background (as
  in #141), take total_tokens and duration from its task notification.
  PARTLY FIXED can come out: when it does, write which tests are left
  failing.
- At the end, add to `counts.md` a summary:
  1. Step 1 for this round alone, and with the earlier runs: FIXED of 4
     for each D and way (D1, D2, D4 and D3 of ShlJS with #137; D3 of N
     with #141, not with #137's D3 of N, which was the version before
     widening).
  2. Step 2 for this round's FIXED sessions, with the same columns as
     results/m4-debug/counts.md.
- `notes.txt` as before, and in it: start-like-new-server.sh now has the 3
  lines of #145 (a comment and the skip of ~/.claude); M4 has no rm guard,
  so it works as in #137, but the subagents read 3 more lines.
- Stop the processes you or the subagents started, by their PID only.
- Do not open a pull request, and do not push; M4 puts this folder
  (without node_modules) into `experiments/ai-compare/results/m4-debug-r4/`.
