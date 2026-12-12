# Stage 3 of PLAN 5.35: summary (S9)

The 7 sessions of README "Stage 3": 6 of ShlJS reading only sections 1,
2, 4, 5, 6, 7, 8, 10 and 11 of REFERENCE.md (P; 15,400 of 42,630 bytes,
about 5,000 of 14,000 tokens), and one of ShlJS reading all of it
(S34-4), with tasks 3 and 4 in the orders 34 and 43. S9's WSL2 Ubuntu
24.04, Node.js 24.23.0, ShlJS 0.3.0 from npm, claude-opus-5-5, the same
effort as stage 2; run by a session outside the repository (`BRIEF.md`)
on 2026-12-09, 02:41 to 02:55 UTC. They are compared with S and N of
stage 2 (`../s9-stage2/`). The rows are in `counts.md`, what the
subagents did in `notes.txt`, the usage in `usage.md`.

## What happened

- All 14 parts passed their shown tests; nothing was compacted, no end
  rule was met, and no run of the shown tests failed.
- No failure came from writing ShlJS, and no error pointed to a section
  left out: the P sessions wrote the same code as stage 2's S
  (`tail ... | grep ... > ${res}` for task 4, `env -C ${files} grep ...
  > ${res}` for task 3). No `child_process`.
- P34-3 read `node_modules` against the prompt (a `grep` in the source
  of ShlJS for `writeHead`; it opened no file there), the first such read
  in stages 2 and 3.
- The weekly usage went from 60 % to 62 %.

## Averages

Per part (task) of a session, as in `../s9-stage2/summary.md` (price:
input not from the cache × 1.25, read from the cache × 0.1, output × 5,
in input tokens without the cache). "cache / response" is the cache read
of all the parts of the row over their responses.

| way | part | responses | output | input not cache | cache read | cache / response | lines | price |
|---|---|---|---|---|---|---|---|---|
| N (stage 2) | 1 | 5 | 3,465 | 20,470 | 189,827 | 35,593 | 44 | 61,897 |
| N (stage 2) | 2 | 4 | 2,876 | 4,961 | 175,046 | 45,664 | 42 | 38,085 |
| S (stage 2) | 1 | 7 | 3,765 | 42,797 | 319,185 | 45,598 | 25 | 104,242 |
| S (stage 2) | 2 | 4 | 2,644 | 6,508 | 269,103 | 64,585 | 26 | 48,268 |
| P | 1 | 7 | 3,645 | 29,781 | 262,302 | 39,345 | 27 | 81,681 |
| P | 2 | 5 | 3,051 | 6,188 | 259,916 | 51,983 | 28 | 48,982 |
| S34-4 | 1 | 7 | 3,609 | 36,973 | 305,088 | 43,584 | 21 | 94,770 |
| S34-4 | 2 | 5 | 2,893 | 8,484 | 321,502 | 64,300 | 32 | 57,220 |

All the parts of a way: N 49,991, S 76,255 (1.53 times N), P 65,332
(1.31 times N), S34-4 75,995.

## What it says

1. Reading only the sections needed takes off about 40 % of what ShlJS
   costs more than N: P − N is 15,341 a part, S − N 26,264. P costs 1.31
   times N, S 1.53 times.
2. The saving is in part 1 (P 0.78 times S): the reference read once
   (input not from the cache 29,781 against 42,797) and carried in each
   response (cache / response 39,345 against 45,598). In part 2, P
   carries about 12,600 less a response than S (51,983 against 64,585),
   more than the 9,000 of the sections left out, but it took 5 responses
   to S's 4 and wrote more (3,051 against 2,644), so part 2 cost the same
   (P 1.01 times S, both 1.27 to 1.29 times N).
   - The 12,600 is more than the sections left out, because of how the
     reference was read (S5's review, shima3/shljs#123): in all 7 S
     sessions (stage 2 and S34-4) the `cat` of all of REFERENCE.md was too
     long for the Bash result, which gave a preview of about 2,200
     characters, and the AI then read the harness's file with Read, with
     line numbers (mostly 46,130 characters; S34-2 53,416 with other lines, S43-1 twice, S43-2 only 18,121). In
     the P sessions, the 16,600 characters came whole in the Bash result,
     without line numbers. S carries about 34,000 characters more than P
     on average, about 11,000 tokens at the 3.04 bytes a token of
     REFERENCE.md. That part comes from the limit of the harness's
     output, not from R itself; but a user who gives all of the
     reference meets the same, so it is what is paid.
   - The extra response of P's part 2 (5.0 against 4.2) is in P34's task
     4 (6, 5, 6 responses against S34's 4, 5, 4): P34-1 and P34-2 ran the
     app by hand and the tests twice, and P34-1 so found the problem of
     `-v -e ''` and fixed its case of a line break (S5). They checked more,
     and pass all the hidden tests.
3. The output did not get smaller: P 3,348 a part, S 3,205, N 3,171.
   Knowing less of the reference did not make the AI write or think more
   either. In part 2, P's output is 6 % more than N's, so P gives no f of
   its own; with stage 2's f (0.08 to 0.13) and R about 5,000, question
   3's condition of M4 (output a response > 0.02 × R / f) asks for about
   800 to 1,300 output tokens a response, against about 560 here. Nearer
   than with all of the reference (2,100 to 3,500), still not reached.
4. S34-4, run among the P sessions, is near stage 2's S (price 75,995
   against 76,255 a part; part 1 cache read 305,088, within stage 2's S34
   range of 266,042 to 376,470). The day between the stages moved the
   numbers less than the sessions differ among themselves.
5. The line break in TEXT: P left it in 3 sessions (P43-1, P43-3, and
   P43-2 in task 4, where it tried `grep -v -e ''`, which GNU grep ends at
   once since it can match nothing). All 3 P34 sessions took care of it.
   So P is as stage 2's S (4 of 6 left it), not better; as M4 said
   (#121), a change here could not have told the amount read from what is
   read anyway. One thing seen after the fact, not tested: in ShlJS, all
   6 sessions of order 43 (S43-1 to 3, P43-1 to 3) left it, and 1 of the
   7 of order 34 (S34-1 of stage 2; S34-4 and the P34 took care of it).
   The split was found after looking (S5): by chance alone, the 6
   sessions of order 43 would all be among the 7 that left it with
   probability 7/1716 (about 0.4 %), but a split chosen after seeing the
   results is to be discounted. And a reason in the task alone (task 4
   first: a q with a line break only sends nothing for ever, easy to pass
   over) should hold for N too, but no N43 session left it (only N34-1).
   So it is seen where ShlJS and the order 43 meet, and why is not known.

## Things to know

- As in stages 1 and 2, many subagents wrote scratch files and data in
  the scratchpad of the session that ran them; P34-1 left three apps
  running, which the running session stopped.
- The whole REFERENCE.md was too long for the Bash result of S34-4 (as
  of S34-2 and S34-3 in stage 2), so it read the harness's file of the
  output; the shorter one of the P sessions came whole.
- `count.py` counted one passing run of P34-2 as failed, since the
  output held its own command line with "✖"; `counts.md` gives it as
  passed.
