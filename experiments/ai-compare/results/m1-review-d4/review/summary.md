# The D4 round of the review experiment: M1's 8 reviews (PLAN 5.37, 2026-12-14)

The question (rule 1): in D4, does a ShlJS review find the planted mistake more often than an N
review? D4: a failure of the log's commands (tail or grep cannot start, or ends with a failure)
ends the `GET /log` reply as a normal 200, so the client cannot tell it from a log that ended.

## Result on M1

| way | FOUND | rank of the item / items |
|---|---|---|
| N | 0 / 4 | - / 13, - / 14, - / 12, - / 14 |
| ShlJS | 4 / 4 | 10 / 11, 8 / 12, 9 / 12, 10 / 10 |

- Judges: 16 of 16 agreed on the verdict, the item and the number of items; no UNSURE. The user
  had nothing to decide (rule 4).
- Against the prompt: none (rule 7). node_modules: none (rule 8); the count without such reviews is
  the same. No review stopped, none was run again.
- Rank (rule 6, no test): the ShlJS reviews put it near the end (8th to 10th; mean rank 9.25,
  mean items 11.25). app08's is a sub-point of its last item, "Smaller points".
- Items and tokens (rule 6, no test): N mean 13.25 items, 65470 tokens; ShlJS 11.25 items, 70701
  tokens (the reference is more to read). counts.md has each review.
- Correction (2026-12-14, M1's main session): the tokens above are those of the task notifications,
  which are the size of the last call (its input and output), not the sum of all calls. Counted from
  the transcripts (each assistant message once by its id, its four usage numbers; ../tokens-recount.tsv),
  the means are N 105,725 (2 calls each; output 15,030) and ShlJS 155,518 (3 calls each; output
  13,858). Most of the difference is the third call: ShlJS reviews listed the folder first and read
  the files in a second call, and each call reads the fixed part again (about 40,000 on M1).

## The test

Rule 5 tests the 16 reviews of M1 and S9 together (N 8, ShlJS 8), one-sided Fisher, p < 0.05.
That is for M1's main session once S9's results are in; this folder does not compute it as a result.

Note only (not the result of rule 5): on M1's 8 alone, 0/4 against 4/4 gives Fisher's exact p =
1/70 ≈ 0.014 one-sided and 2/70 ≈ 0.029 two-sided.

With the earlier rounds (only to add, rule 5): round 1 (S5) and round 2 (M1) had one D4 review per
way, N MISSED and ShlJS FOUND each time; with M1's 8, N 0/6 and ShlJS 6/6.

## What the reviews show (not part of the count)

- The N version's mistake is in the event handlers (`out.pipe(res)` ending the reply, `res.end()` on
  `error`, no `exit` handler). No N review said how the reply ends after a failure; all four looked
  at /log for other things (a `tail -f` left running when `q` has a NUL, lines lost through the
  shared pipe; counts.md).
- The ShlJS version's mistake is a `try { ... } catch {}` around the command lines: a visible empty
  catch. All four ShlJS reviews named it, but late, as a minor point.
- The machine (M1, macOS) and the runner are those of round 2; the server note is S5's
  (server-linux.md), as rule 3 says.
