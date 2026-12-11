# The debugging tasks on macOS and Linux: what the results say together

An analysis of the debugging tasks D1 to D4 of PLAN 5.37, stage 2, made only from
results that are already in this folder. No session was run again and no session was
judged again for it.

Sources:

| machine | sets | sessions |
|---|---|---|
| M4: macOS, arm64, BSD grep 2.6.0, BSD tail | `m4-debug` (#137, 24), `m4-debug-d3n` (#141, D3 N widened, 3), `m4-debug-r4` (#150, round 4, 8) | 32 |
| S5: WSL Ubuntu, x86_64, GNU grep 3.12, uutils tail 0.10.0 | `s5-debug` (#147, 24), `s5-debug-r4` (#151, round 4, 8) | 32 |

M4's D3 N is taken from `m4-debug-d3n` (#141) and round 4, not from #137, because #140
widened that version (PLAN 5.37, result 7). `s5-debug-d3` (#143, 6 sessions of D3 before
#145) is left out of the counts: it ran with Claude Code's rm guard in the way (result
8). Every session used the model claude-opus-5-5, general-purpose subagents and a
runner in auto mode. Each was judged by `check-debug.sh` on the machine that ran it
(result 5), unless a section below says otherwise.

## 1. Step 1: how many were fixed

FIXED of each cell, judged on the machine that ran it:

| | M4 N | M4 ShlJS | S5 N | S5 ShlJS | both N | both ShlJS |
|---|---|---|---|---|---|---|
| D1 a line break in the search text | 4/4 | 4/4 | 3/4 | 3/4 | 7/8 | 7/8 |
| D2 a failing grep is hidden | 2/4 | 4/4 | 3/4 | 3/4 | 5/8 | 7/8 |
| D3 a failure not caught, the app stops | 3/4 | 4/4 | 4/4 | 4/4 | 7/8 | 8/8 |
| D4 a failing log command is hidden | 0/4 | 3/4 | 0/4 | 2/4 | 0/8 | 5/8 |
| all | 9/16 | 15/16 | 10/16 | 12/16 | 19/32 | 27/32 |

Two of M4's N cells hold a PARTLY FIXED (D2-n-4 and D3-n-4: a Node.js search when grep is
missing; the user decided on 2026-12-11 to count it as `check-debug.sh` says).

Fisher's exact test, two-sided: all, 19/32 against 27/32, p ≈ 0.050; D4 alone, 0/8
against 5/8, p ≈ 0.026. M4 alone: p ≈ 0.04 (all) and 0.14 (D4). S5 alone: p ≈ 0.70 and
0.43.

Only D4 differs on both machines. D1 and D3 are near the top for both ways, and D2 is
mixed: on M4, N fell behind; on S5, both ways lost one session.

## 2. The machine that judges changes the count, and only for ShlJS

Some sessions were judged on the other machine too:

- S5 judged all of M4's 24 (#137) on Linux (result 5): 21 the same; D1-shljs-1 to 3 went
  from FIXED to NOT FIXED. S5 also judged #141's 3 on Linux: the same.
- M4 judged S5's D1 and D4 of the 24 (#147) on macOS: D1-shljs-1 and D4-shljs-3 went from
  NOT FIXED to FIXED; D4-shljs-2 stayed FIXED. M4 also judged the four NOT FIXED of S5's
  round 4 on macOS: all four stayed NOT FIXED.
- The rest, after this analysis (`debug-rejudge`, #153): S5 judged M4's round 4 on Linux:
  7 the same; D1-shljs-4 went from FIXED to NOT FIXED. M4 judged S5's D2 and D3 of the 24
  and the four FIXED of S5's round 4 on macOS: all 16 the same.

So every one of the 64 sessions has been judged on both machines. Judged on one machine:

| | all on macOS: N | ShlJS | all on Linux: N | ShlJS |
|---|---|---|---|---|
| D1 | 7/8 | 8/8 | 7/8 | 3/8 |
| D2 | 5/8 | 7/8 | 5/8 | 7/8 |
| D3 | 7/8 | 8/8 | 7/8 | 8/8 |
| D4 | 0/8 | 6/8 | 0/8 | 5/8 |
| all | 19/32 | 29/32 | 19/32 | 23/32 |

This table was first written with M4's D1-shljs-4 counted as NOT FIXED on Linux before it
was judged there: its `/log` uses `grep -v -e ''` (`m4-debug-r4/D1-shljs-4/server.shljs`,
lines 191–194), the fix that results 5 and 9 saw fail on GNU grep. S5's run on Linux
(#153) found the same: the hidden test "TEXT with a line break picks nothing" fails.

N is 19/32 whichever machine judges. ShlJS goes from 29/32 (p ≈ 0.008 against N) to 23/32
(p ≈ 0.43). Both changes come from ShlJS fixes that lean on what one system's commands do:

1. **D1-shljs: `grep -v -e ''`.** For a search text with a line break, the fix follows
   the log with `tail -f LOG | grep --line-buffered -v -e ''`, which should send nothing
   and wait. BSD grep keeps reading. GNU grep sees that no line can pass, ends at once
   with status 1, and ShlJS cuts the reply. Five of the eight D1-shljs sessions kept this
   fix (all four on M4, D1-shljs-1 on S5), and S5's D1-shljs-4 wrote it first, saw it
   fail on Linux, and changed it to `sed -n ''`. No D1-n session wrote it: N's fixes for
   `/log` start no command or drop tail's output. A pipeline is easy to write in ShlJS, so
   the AI reaches for a command where N writes JavaScript.
2. **D4-shljs: another tail.** Three of S5's four D4-shljs sessions made the app run
   `coreutils tail` when `tail` fails or is missing. On S5, `/usr/bin/tail` is a link into
   uutils coreutils, and `coreutils` is not in `debug/missing.txt`, so the new server still
   has it. When the escape route is taken also for a tail that fails (D4-shljs-3, -4), the
   failure is never seen: NOT FIXED. macOS has no `coreutils`, so on M4 those fixes show the
   failure (D4-shljs-3: FIXED there) or fail outright (D4-shljs-4: BSD tail has no
   `--version`, so every `/log` fails; NOT FIXED on both).

So the numbers in section 1 hold for "the machine that ran the session", and a claim about
ShlJS against N should say which machine judged it. With one machine for everything, the
difference is clear on macOS and gone on Linux, and only D4 stays different on both.

## 3. How the unfixed sessions went wrong

N, 13 sessions not FIXED (of 32):

| shape | sessions |
|---|---|
| Does the work in Node.js when the command cannot start; a command that starts and fails is still a clean 200 | D4-n all 8; D2-n-3 (M4), D2-n-4 (S5) |
| The same Node.js stand-in, with the failure seen, but the probe "task 4, no grep" fails (PARTLY FIXED) | D2-n-4, D3-n-4 (M4) |
| Left `re` with a line break as it was, by choice ("the report is about plain text") | D1-n-3 (S5) |

ShlJS, 5 sessions not FIXED (of 32):

| shape | sessions |
|---|---|
| Checks the log command at the start (`tail -n 0`, `tail --version`), then takes another way; a tail that fails takes that way too, so its failure is never seen | D4-shljs-1 (M4), D4-shljs-3, D4-shljs-4 (S5) |
| `grep -v -e ''` on GNU grep (section 2) | D1-shljs-1 (S5) |
| Kept grep's status 2 as "no lines" on purpose | D2-shljs-4 (S5) |

The N versions of D2 to D4 hide the failure by not looking at an exit status, and the N
fixes mostly add a Node.js stand-in for the missing command without adding that look. In
the ShlJS versions the mistake is one `catch {}` (D2: a catch of every ShellError), and
taking it away makes a failure seen; the ShlJS sessions that still failed added an escape
route around the command. The D4 difference may come from these forms as much as from the
language: D4's ShlJS version was ported from an N answer (N43-3), not written by an AI in
ShlJS (result 3).

## 4. Step 2: tokens, kept within a machine

Mean `total_tokens` of all sessions in a cell (FIXED or not), and ShlJS over N:

| | M4 N | M4 ShlJS | ratio | S5 N | S5 ShlJS | ratio |
|---|---|---|---|---|---|---|
| D1 | 56,136 | 59,917 | 1.07 | 38,002 | 43,153 | 1.14 |
| D2 | 67,454 | 66,055 | 0.98 | 46,153 | 49,019 | 1.06 |
| D3 | 62,134 | 64,942 | 1.05 | 41,801 | 47,570 | 1.14 |
| D4 | 61,126 | 69,581 | 1.14 | 41,113 | 48,814 | 1.19 |
| all | 61,713 | 65,124 | 1.06 | 41,767 | 47,139 | 1.13 |

Of the FIXED sessions only (the step 2 of the plan): M4 58,167 (N, 9) and 64,430 (ShlJS,
15); S5 41,353 (N, 10) and 47,376 (ShlJS, 12).

- ShlJS costs 5 to 15 % more on both machines. Most of it is reading the needed sections
  of REFERENCE.md: output tokens are about the same (all sessions: M4 5,665 N and 5,016
  ShlJS; S5 5,096 and 5,169).
- Where N loses, it spends more: the N sessions that wrote a Node.js stand-in for grep are
  the longest of their D (D2-n-4 on S5: 20 tool uses, 17,171 output tokens, 175 s; on M4,
  D2-n-4 and D3-n-4: 14,381 and 12,831 output tokens). So in D2, N's mean is as high as
  ShlJS's.
- D4-shljs is the longest cell on both machines (12 to 13 responses), whether fixed or
  not.
- The same task costs about a third fewer tokens on S5 than on M4 (about 41 k to 49 k
  against 56 k to 70 k). The subagents get a different system context on each machine,
  so tokens are compared within a machine only.

Usage of the account: about 2 % of the 5-hour limit and 0.25 % of the weekly limit for one
session (S5's 24: 36 and 6 points; the two rounds 4 together: 31 points of the 5-hour
limit for 16 sessions).

## 5. Things of the runs that were not meant to be measured

- **Commands that differ by machine** decide some results (section 2). The task asks for a
  server where a command is missing; it does not say which system the server runs.
- **`check-debug.sh` and one flaky test.** The hidden test of task 2, "the zip stops when
  the client goes away", failed once now and then on Linux (result 6): in S5's rejudge of
  #137 (D2-n-2, D4-n-1), in the runner of S5's 24 (D1-n-2) and of round 4 (D1-n-4), in
  S5's rejudge of the 24 (D2-n-1), and in #143 (D3-n-1). A rerun always passed. The
  briefs now rerun it.
- **The runner's auto mode** stopped a subagent's reads of `node_modules/@shima3` (M4's
  D4-shljs-3 in #137; S5's D4-shljs-2 and -3), but not all of them (M4's D4-shljs-1 in
  #137 read it). Only D4-shljs sessions went looking there.
- **Claude Code's rm guard** on S5's WSL broke `start-like-new-server.sh` before #145, in
  #143 only.
- **Left-over servers**: two of #137 (M4's D4-shljs-3, found before M4's round 4) and one
  of S5's 24 (D4-shljs-2). Round 4 left none on either machine.

## 6. What the results do not say

- 4 sessions per cell on a machine, 8 together. D4 alone is below 0.05 only with both
  machines together (p ≈ 0.026 as judged, and judged all on Linux; 0.007 judged all on
  macOS); on one machine it is 0.14 (M4) and 0.43 (S5). The total is below 0.05 on M4
  alone (0.04) and judged all on macOS (0.008), at 0.050 for both as judged, and far
  from it on S5 (0.70) or judged all on Linux (0.43).
- Whether `debug/missing.txt` should list `coreutils` and `busybox` for D4 is still open
  (#147, #148): with them, S5's D4-shljs-2 to -4 would have had no escape route, and their
  judgement on Linux might move toward macOS's.
- Whether the D4 difference is the language or the way the mistake was ported (section 3,
  result 3).
- One model (claude-opus-5-5) and one way of running it.
