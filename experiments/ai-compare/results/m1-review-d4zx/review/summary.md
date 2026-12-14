# The review round of D4 in zx on M1 (PLAN 5.37 "レビュー実験の zx の D4 の回", 2026-12-14)

The questions (rule 1): in D4, does a zx review find the planted mistake less often than a ShlJS
review, and more often than an N review? D4: a failure of the log's commands (tail or grep cannot
start, or ends with a failure) ends the `GET /log` reply as a normal 200, so the client cannot tell it
from a log that ended. The zx version wraps the /log commands in `try { ... } catch {}`, as the ShlJS
version does (debug/D4/zx/server.mjs, #206).

## Result

| way (run) | FOUND | rank / items | mean tokens (sum) | mean output | calls | mean read |
|---|---|---|---|---|---|---|
| zx (this round, M1) | 1 / 4 | 11 / 13; - / 12, - / 14, - / 11 | 106,457 | 17,512 | 2 | 9,987 |
| ShlJS controls (this round, M1) | 1 / 2 | 8 / 13; - / 12 (app03, the user: MISSED) | 153,139 | 12,944 | 3 | 16,422 |
| N (D4 round, M1's 4) | 0 / 4 | - / 13, - / 14, - / 12, - / 14 | 105,725 | 15,030 | 2 | 10,410 |
| ShlJS (D4 round, M1's 4) | 4 / 4 | 10 / 11, 8 / 12, 9 / 12, 10 / 10 | 155,518 | 13,858 | 3 | 16,289-17,295 |

(The D4 round's numbers are from results/m1-review-d4/tokens-recount.tsv and its review/; the read of
the D4 round is computed from its transcripts the same way, ../tokens-recount.cjs.)

- Judges: 10 of 12 agreed; both judges of app03 (ShlJS control) said UNSURE (item 6 of 12). The user
  decided MISSED (rule 4), from the judges' texts, with the rule "FOUND if the item says that it should
  be an error and is not; else MISSED" (「エラーにすべきなのにエラーにならないという指摘なら FOUND、そうでなければ
  MISSED では？」): item 6 objects that the reply ends instead of following the log, and its fix treats a
  NUL like "\n"; it never says the failure should be an error. Nothing against the prompt (rule 7); no review stopped, none was run again.
- All four zx reviews named zx's keeping of all output in memory (/zip, /log), as item 1, 1, 2 and 3.
  That item is in the zx version only (PLAN "言えないこと"), so the zx ranks and item counts are read
  with it: app04's D4 item is 11 of 13 with the memory item as 1.

## The test (rule 5)

Fisher's exact test of zx's 1 FOUND of 4 against the D4 round's 8 each (M1 and S9 together):

| against | one-sided | p | two-sided p |
|---|---|---|---|
| ShlJS 7/8 (zx fewer) | 1/4 vs 7/8 | 0.067 | 0.067 |
| N 0/8 (zx more) | 1/4 vs 0/8 | 0.33 | 0.33 |

These are the p that PLAN gives beforehand for 1/4 (ShlJS p ≈ 0.067, N p ≈ 0.33). Neither is below
0.05, so, as PLAN says for 1/4: どちらとも言えない (neither can be said). Whether to add reviews is decided
in a PR before adding them (rule 5).

The two ShlJS controls are not in the test. They are 1 FOUND of 2 (app01 FOUND, app03 MISSED by the
user's decision), not both MISSED, so the case PLAN names (suspect the day or a change of the model)
does not arise. 1/2 is below the D4 round's ShlJS (M1 4/4, all 7/8); with two reviews this says little,
but it is written here for reading the zx result.

## Read amount against the size of what was read (rule 6, no test)

| version | server file (bytes) | REFERENCE.md (bytes) | 350 tokens/KB x (code + REFERENCE.md) | read (M1) | rest |
|---|---|---|---|---|---|
| zx | server.mjs 9,703 | - | 3,396 | 9,972-10,003 | about 6,590 |
| N | server.js 10,564 | - | 3,697 | 10,395-10,426 (D4 round) | about 6,710 |
| ShlJS | server.shljs 8,660 | 16,793 | 8,909 | 16,422 (here); 16,289-17,295 (D4 round) | about 7,500-8,400 |

(KB = 1,000 bytes. TASKS.md, 4,168 bytes, and package.json, 73-74 bytes, are read in every version
and are in the rest.) The rest is about the same for zx and N (one call that reads all, with `cat -n`);
for ShlJS it is about 900-1,700 more. The ShlJS reviews used three calls (the folder listed with
`wc -l` first, then the files in two more commands), whose call text and output are in the read too;
this runner did not split the rest further.
zx's read is a little below N's, as its code is shorter; that is not read as "less because of zx's
syntax" (rule 6). The sums of tokens are only compared within M1: zx about the same as N (2 calls
each), ShlJS about 47,000 more (one more call, which reads the fixed part again).

## What it can and cannot say (PLAN)

- 1/4 is between the two: it does not show that zx reviews find D4 less often than ShlJS reviews, nor
  more often than N reviews. One zx review (app04) said it in the words of the criterion ("The client
  gets an empty 200"), so a visible empty `catch {}` in zx can be found, but here it was found once in
  four, against 4/4 of M1's ShlJS reviews in the D4 round and 1 of the 2 ShlJS controls today.
- The zx reviews spent their first items on zx itself: the memory zx keeps of all output (all four),
  a NUL in `q` that bash cuts (three). None of those is in the N or ShlJS versions, and the zx version
  has the memory problem as a real problem (PLAN), so the zx reviews had one more true problem at the
  top of their lists; the rank of D4 is read with that.
- Only Claude Opus 5.5. zx ran on M1 only; the 8 + 8 it is compared with are of M1 and S9. One
  mistake, D4, and the zx version was moved from ShlJS by M1, not a mistake that an AI made in zx.
