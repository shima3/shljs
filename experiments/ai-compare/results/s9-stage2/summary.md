# Stage 2 of PLAN 5.35: summary (S9)

The 12 sessions of README "Stage 2": ShlJS (S) and N, tasks 3 and 4 in
the orders 34 and 43, three rounds. S9's WSL2 Ubuntu 24.04, Node.js
24.23.0, ShlJS 0.3.0 from npm, claude-opus-5-5, the same effort for all;
run by a session outside the repository (`BRIEF.md`) on 2026-12-08,
22:37 to 23:04 UTC. The rows are in `counts.md`, what the subagents did in
`notes.txt`, the usage in `usage.md`.

## What happened

- All 24 parts passed their shown tests; nothing was compacted, and no
  end rule was met. One run of the shown tests failed (S43-1 part 1: no
  `res.flushHeaders()`, the catch that README "Stage 2" names).
- No failure came from writing ShlJS. Every ShlJS session wrote task 4
  as one pipeline into `> ${res}`
  (`tail -n +1 -f ${log} | grep --line-buffered -F -e ${q} > ${res}`),
  and task 3 as `env -C ${files} grep ... > ${res}`. No ShlJS session
  used `child_process`.
- Hidden tests: only "TEXT with a line break", in 4 ShlJS sessions
  (S34-1, S43-1, S43-2, S43-3) and 1 N session (N34-1). A session that
  gave such a TEXT to `grep -e` in one task did so in the other too.
- The weekly usage went from 53 % to 57 % (the 5-hour one 0 to 23 %).

## Averages

Per part (task) of a session. "price" is the rough one of run 3 and the
sessions of stage 1: input not from the cache × 1.25, read from the
cache × 0.1, output × 5. Its unit is one input token without the cache:
the weights are the ratios of the prices of the Claude API (writing to
the cache 1.25, reading from it 0.1, output 5; the plain input, 10 to 18
tokens a part, is put with the writing). It serves to compare ShlJS and
N; on the Team plan what counts is the share of the usage (M4's review,
shima3/shljs#120). Time is the AI's.

| way | place | responses | tool uses | output | input not cache | cache read | time (s) | lines | price |
|---|---|---|---|---|---|---|---|---|---|
| N | part 1 | 5 | 5 | 3,465 | 20,470 | 189,827 | 42 | 44 | 61,897 |
| N | part 2 | 4 | 4 | 2,876 | 4,961 | 175,046 | 34 | 42 | 38,085 |
| S | part 1 | 7 | 8 | 3,765 | 42,797 | 319,185 | 50 | 25 | 104,242 |
| S | part 2 | 4 | 4 | 2,644 | 6,508 | 269,103 | 39 | 26 | 48,268 |

| way | task | responses | tool uses | output | input not cache | cache read | time (s) | lines | price |
|---|---|---|---|---|---|---|---|---|---|
| N | 3 | 4 | 4 | 3,129 | 12,378 | 179,001 | 39 | 42 | 49,016 |
| N | 4 | 5 | 5 | 3,212 | 13,054 | 185,872 | 38 | 44 | 50,967 |
| S | 3 | 6 | 6 | 3,316 | 26,307 | 285,433 | 43 | 22 | 78,006 |
| S | 4 | 6 | 6 | 3,094 | 22,998 | 302,855 | 45 | 30 | 74,504 |

All 12 parts of a way: N 3,171 output, price 49,991; S 3,205 output,
price 76,255 (1.53 times N).

## What it says

1. ShlJS writes fewer lines (26 against 43 a part, 40 % fewer; task 4: 30
   against 44), but not fewer output tokens (3,205 against 3,171). Task 4
   was chosen for a larger f (PLAN 5.35, M4), and its output is only 4 %
   smaller in ShlJS (3,094 against 3,212). The lines saved are short ones
   (`spawn`, `on("close")`, `kill`); the thinking and the checks around
   them cost the same in both ways.
2. ShlJS costs 1.53 times N here, more than the 1.26 of the 3-task
   sessions of stage 1: with two tasks a session, REFERENCE.md (in the
   input not from the cache of part 1, and then in every read from the
   cache) is shared by fewer tasks. Part 2 alone costs 1.27 times N
   (48,268 against 38,085), and that is mostly the context carried: each
   response of part 2 reads about 67,000 tokens from the cache in ShlJS
   and 44,000 in N, of which about 14,000 is REFERENCE.md and about 9,000
   the longer part 1. The output of part 2 is 232 smaller (× 5: 1,160);
   the cache read is 94,057 larger (× 0.1: 9,406) (M4's review).
3. f, the share of the output that knowing ShlJS saves. The difference
   of differences, (S part 1 − part 2) − (N part 1 − part 2), is output
   +532 ± 430 and responses +1.3 ± 0.5, but it holds the reading of
   REFERENCE.md in part 1 (about 3 responses in every ShlJS session): it
   measures what is paid once, not f (M4's review; #118 said so too).
   f is better seen in part 2, where both ways have read what they need
   (M4's way in #118):

   | part 2, output | ShlJS | N | difference |
   |---|---|---|---|
   | task 3 | 2,318 | 2,735 | −417 (−15 %) |
   | task 4 | 2,971 | 3,017 | −46 (−2 %) |
   | both, mean | 2,644 | 2,876 | −232 ± 229 (−8 %) |
   | both, median | 2,572 | 2,966 | −394 (−13 %) |

   So f is about 0.08 to 0.13 (the medians of 3 sessions are single
   values; N43-1's 2,150 pulls the mean of task 3 down). Question 3's
   condition of M4 (output a response > 0.02 × R / f, R ≈ 14,000) then
   asks for about 2,100 to 3,500 output tokens a response; these parts
   have about 550 (3,205 / 5.75). Tasks of this size do not pay back
   REFERENCE.md. Task 4, chosen for a larger f, saved only 2 % (median
   4 %) in part 2.

   Split as in #118 (the JSON of the tool inputs / 3.5, and the rest,
   mostly thinking; M4), the output of part 2 is 1,319 against 1,470 in
   the tool inputs (−151 ± 119, −10 %) and 1,286 against 1,381 in the
   rest (−95 ± 112). The code is 40 % shorter but what is written only
   10 % smaller, which fits 1: the lines saved are short ones. In part 1,
   the rest is 270 ± 380 larger in ShlJS (thinking after reading
   REFERENCE.md, it seems).
4. The line break in TEXT: with stage 1 (ShlJS 4 sessions, N 1), ShlJS
   left it in 8 of 12 sessions and N in 2 of 12 (Fisher's exact test, two
   sides, p ≈ 0.04). It is of the task, not of writing ShlJS, but it is
   more often missed in ShlJS. A guess, not checked: in N the AI builds
   the argument list of `spawn` itself and looks at each argument; in
   ShlJS `-e ${q}` reads as done. The transcripts cannot tell (M4's
   review): the thinking is empty in them, and the visible text gives no
   reason. The sessions that took care of it (S34-2, S34-3 and the N
   ones) had the check in the first code they wrote, not after a test.
   `-e ${q}` and `"-e", q` give grep the same; another reading, that the
   ShlJS sessions spend their attention on REFERENCE.md in part 1, cannot
   be told apart. This was not looked for in advance, so it is a
   hypothesis.

## Things to know

- Many subagents wrote scratch scripts and test data in the scratchpad of
  the session that ran them (outside DIR), and some ran the app by hand
  with data under `/tmp`, as in stage 1. S43-2 left its app running with a
  573 MB data folder; the running session stopped it and removed the
  folder.
- The subagents' own `grep` in the Bash tool is Claude Code's ugrep
  function, as in stage 1; the apps run GNU grep from PATH.
- The tests' `stop()` of shima3/shljs#119 was in use; no run of the tests
  hung.
