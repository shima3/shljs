# PLAN 5.37: D5, D6 and D8 without the hint comments, once each (M1)

You run, on M1 (macOS, arm64), 6 debugging sessions: D5, D6 and D8 in N
and ShlJS once each, in the versions of S5's pull request shima3/shljs#160,
which removes the comments next to the planted mistakes. In #159 the same
tasks with those comments were all FIXED quickly, and the subagents went
straight to the comments. The user asked (2026-12-12) to see the effect
of #160 before it is approved: whether, without the comments, the
subagents still find the mistake as fast.

Run them exactly as `/Users/shima/ai-compare-runs/m1-debug5/BRIEF.md`
says (read it, and the briefs and README sections it names), with the
changes below. Talk to the user in Japanese. When you ask the user a
question with choices, label them a, b, c and say that a letter is an
answer. The user may follow you over Remote Control, so make each closing
message stand on its own.

## Changes from m1-debug5/BRIEF.md

- Work in `/Users/shima/ai-compare-runs/m1-debug5-nohint/` (this folder).
  `finish.sh` here runs the check of the #160 worktree.
- The scripts are those of the worktree of #160 (e2d410d):
  `/Users/shima/ai-compare-runs/shljs-160/experiments/ai-compare/`. Use
  its `setup-debug.sh` and `check-debug.sh`, not those of
  `/Users/shima/Claude/shljs`. Do not change the worktree.
- Before the first session, check that the comments are gone in the
  folders you make: `grep -n "A slow client\|sent together\|need not wait\|nothing awaits" NAME/server.*`
  prints nothing.
- Run 6 sessions, one at a time, in this order (ABBA, the opposite of
  #159's first round): D5-n-1, D5-shljs-1, D6-shljs-1, D6-n-1, D8-n-1,
  D8-shljs-1.
- The setup command:
  `MODEL=<your model id> SHLJS_VERSION=0.3.0 GREP_OF_BASH="$(grep --version | head -1)" /Users/shima/ai-compare-runs/shljs-160/experiments/ai-compare/setup-debug.sh Dk n|shljs /Users/shima/ai-compare-runs/m1-debug5-nohint/NAME`
- Servers: the subagents' prompt stays as README says. But after each
  session, you check with `ps` that nothing it started is left, and stop
  what is left by its PID only (never `pkill`). Note in notes.txt how
  each subagent stopped its servers.
- Usage: start only if the 5-hour usage is 70 % or less and the weekly
  one 80 % or less; stop and ask the user past 80 % weekly or 90 %
  5-hour. Write `usage.md` as before.
- In `counts.md`, besides the columns of m1-debug5/counts.md, write for
  each session: the response where it first named the cause, and whether
  it ran the app (or start-like-new-server.sh) before its fix.
- At the end, add to `counts.md` a table that puts each of the 6 beside
  the same session of `/Users/shima/ai-compare-runs/m1-debug5/` (with the
  comments): check, the response where the cause was named, responses,
  tool uses, total_tokens, ms, ran the app before the fix. Say in a few
  lines what changed, without claiming more than one round can show.
- Do not open a pull request, and do not push. When all 6 are done, or
  when you stop, tell the user; M1 puts this folder (without
  node_modules) into the repository.
