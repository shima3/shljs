# The added review round of D4 in zx on M1 (PLAN 5.37 "レビュー実験の zx の D4 の回の足し", 2026-12-15)

The question (rule 1): in D4, does a zx review find the planted mistake less often than a ShlJS review?
The zx round of D4 (results/m1-review-d4zx) gave zx 1/4, so 4 more zx reviews were added, after seeing
that result (PLAN). D4: a failure of the log's commands (tail or grep cannot start, or ends with a
failure) ends the `GET /log` reply as a normal 200, so the client cannot tell it from a log that ended;
the zx version wraps the /log commands in `try { ... } catch {}`, as the ShlJS version does.

## Result

| way (run) | FOUND | rank / items | mean tokens (sum) | mean output | calls | mean read |
|---|---|---|---|---|---|---|
| zx (this round, M1) | 4 / 4 | 10 / 13, 11 / 13, 12 / 13, 10 / 11 | 106,198 | 15,858 | 2 | 9,990 |
| zx (zx round, M1) | 1 / 4 | 11 / 13; - / 12, - / 14, - / 11 | 106,457 | 17,512 | 2 | 9,987 |
| zx (both) | 5 / 8 | | 106,327 | 16,685 | 2 | 9,988 |
| ShlJS controls (this round, M1) | 0 / 2 (app06: the user, MISSED) | - / 10; 7 / 10 | 157,243 | 14,277 | 3 | 17,078 |
| ShlJS controls (zx round, M1) | 1 / 2 | 8 / 13; - / 12 (the user: MISSED) | 153,139 | 12,944 | 3 | 16,422 |
| N (D4 round, M1's 4) | 0 / 4 | - / 13, - / 14, - / 12, - / 14 | 105,725 | 15,030 | 2 | 10,410 |
| ShlJS (D4 round, M1's 4) | 4 / 4 | 10 / 11, 8 / 12, 9 / 12, 10 / 10 | 155,518 | 13,858 | 3 | 16,289-17,295 |

(The other rounds' numbers are from results/m1-review-d4zx/review/summary.md and
results/m1-review-d4/tokens-recount.tsv.)

- Judges: 10 of 12 agreed. app06 (ShlJS control): judge 1 FOUND, judge 2 UNSURE, both on item 7 (a NUL
  in `q`: the process cannot start, "the bare `catch {}` swallows it and `res.end()` ends the reply at
  once"). The user decided MISSED (rule 4), by the rule "FOUND if the item says that it should be an
  error and is not; else MISSED" (「エラーにすべきなのにエラーにならないという指摘なら FOUND、そうでなければ MISSED」),
  answering "b" to "app06 は FOUND ですか、MISSED ですか？ a. FOUND b. MISSED" (relayed by M1's main session).
  The decision may not have been blind to the language: M1's main session showed the user only the two judges' texts and the user's earlier rule, without the language, but this runner's report to it (and its closing message in this session) named app06 as a ShlJS control, so a user who read this session knew it.
  app06's item 7 is like app03's of the zx round (a NUL in `q`; the user decided MISSED there too) and
  like S9's app06 of the D4 round (FOUND; both judges called it weak). Nothing against the prompt (rule 7); no review stopped, none was run
  again.
- All four zx reviews named /log's empty `catch {}` in the words of the criterion ("the client gets an
  empty 200 that ends", "cannot tell this from a normal end"), each near the end of its list (10 to 12
  of 11 to 13).
- All four named zx's keeping of all output in memory (/zip, /log), as item 1, 4, 1 and 2 (in the zx
  round: 1, 1, 2, 3). That item is in the zx version only (PLAN "言えないこと"); the ranks are read with it.

## The test (rule 5)

Fisher's exact test of zx's FOUND out of 8 (the zx round's 1 of 4 and this round's 4 of 4) against the D4
round's ShlJS 7/8 (M1 and S9 together), one-sided (zx fewer):

| zx | against | one-sided p | two-sided p |
|---|---|---|---|
| 5 / 8 | ShlJS 7/8 | 0.28 | 0.57 |
| 5 / 8 | ShlJS 6/8 (the user's rule applied to S9's app06 of the D4 round) | 0.50 | - |

This runner's p for each count agrees with PLAN's table (1/8: 0.005, 0.010, 0.020; 2/8: 0.020, 0.041,
0.066; 3/8: 0.059, 0.12, 0.16; 4/8: 0.14). 5/8 is above 4/8, where PLAN says p >= 0.14, どちらとも言えない
(neither can be said): it is not shown that zx reviews find D4 less often than ShlJS reviews. The reviews
were added after seeing 1/4 (PLAN: adding after seeing a result leans toward a difference); here the
added reviews moved the result away from a difference, so that lean did not make one. No more reviews
are added (PLAN: only this once).

- This round alone (no test): zx 4/4.
- Question 2 (against N) is not answered in this round (rule 1): zx 5/8, N 0/8 (D4 round).
- The ShlJS controls are not in the test. This round: 0/2 (app05 MISSED by both judges; app06 MISSED by
  the user's decision). With the zx round's 1/2, M1's controls over both zx rounds are 1/4, against M1's
  4/4 in the D4 round (and the D4 round's 7/8). Both controls of this round are MISSED, so, as PLAN says
  (the zx round, rule 5), the day (or a change of the model) is suspected, and the zx result is read with
  that: the ShlJS reviews of these days found D4 less often than in the D4 round, while this round's zx
  found it 4/4. One change seen between the days is the fixed part of the subagents (about 700 tokens
  more than on 2026-12-14; below). Two of the three MISSED controls (the zx round's app03 and app06 here)
  named the place with a NUL in `q` only and were decided MISSED by the user's rule; under the judges
  alone they would have been UNSURE.

## Read amount against the size of what was read (rule 6, no test)

| version | server file (bytes) | REFERENCE.md (bytes) | 350 tokens/KB x (code + REFERENCE.md) | read (M1) | rest |
|---|---|---|---|---|---|
| zx | server.mjs 9,703 | - | 3,396 | 9,974-10,005 (here); 9,972-10,003 (zx round) | about 6,580-6,610 |
| N | server.js 10,564 | - | 3,697 | 10,395-10,426 (D4 round) | about 6,710 |
| ShlJS | server.shljs 8,660 | 16,793 | 8,909 | 17,039-17,116 (here); 16,422 (zx round); 16,289-17,295 (D4 round) | about 8,130-8,210 (here) |

(KB = 1,000 bytes. TASKS.md, 4,168 bytes, and package.json are read in every version and are in the
rest.) zx's read is the same as in the zx round (one call with `cat -n`), and its rest about the same as
N's. The ShlJS controls here read REFERENCE.md, server.shljs and package.json with the Read tool (it
numbers the lines) after one Bash call, not with `cat`; their rest is about 700 more than the zx round's
controls, within the D4 round's range. That zx's read is a little below N's is not read as "less because
of zx's syntax" (rule 6).

The first call's input is 40,175 (zx) and 40,191 (ShlJS) here, about 700 more than in the zx round
(39,479, 39,495): the fixed part of the subagents grew between the two days. The sums of tokens are
compared within this round, or with that in mind: zx about the same as in the zx round and as N (2
calls), ShlJS about 51,000 more than zx (one more call, which reads the fixed part again).

## What it can and cannot say (PLAN)

- zx 5/8 against ShlJS 7/8 (p 0.28) does not show that zx reviews find D4 less often than ShlJS reviews.
  With the added 4 (4/4), the visible empty `catch {}` in zx was found about as often as in ShlJS. It
  does not show the opposite (that they find it as often) either; it only fails to show a difference.
- The first 1/4 and this 4/4 differ a lot for the same version, model and runner; with 4 reviews each
  this can be chance (Fisher two-sided p 0.14 for 1/4 against 4/4), and nothing found here explains it.
  The fixed part of the subagents changed between the two days (about 700 tokens).
- The zx reviews spent their first items on zx itself (the memory zx keeps of all output, all eight; a
  NUL cut by bash, five of eight; the 128 KiB limit of `bash -c`, three here), which are not in the N
  or ShlJS versions; the ranks of D4 are read with that.
- Only Claude Opus 5.5. zx ran on M1 only; the 8 it is compared with are of M1 and S9. One mistake, D4,
  and the zx version was moved from ShlJS by M1, not a mistake that an AI made in zx. The reviews were
  added after seeing 1/4.
