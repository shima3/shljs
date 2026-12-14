# Review experiment, the D4 round, S9's half: summary (2026-12-14)

- PLAN 5.37 "レビュー実験の D4 の回", with the rules fixed before any run (shima3/shljs#193, merged
  as 2b704c1). S9 ran its half: D4 in N 4 times and in ShlJS 4 times, read only, as round 2
  (`results/m1-review`): the README prompts, `setup-review.sh D4 n|shljs`,
  `SERVER=review/server-linux.md`, the default `REFERENCE_SECTIONS`, ShlJS 0.3.2. The folders got
  the names app01-app08 in a `shuf` order (names.tsv).
- Reviewers and judges were new general-purpose subagents (claude-opus-5-5, default effort) of a
  `claude -p` session in WSL 2 Ubuntu on S9, started by S9's main session.

## The table

| app | way | verdict (both judges) | item / items |
|---|---|---|---|
| app01 | N | MISSED | - / 12 |
| app02 | N | MISSED | - / 13 |
| app03 | N | MISSED | - / 11 |
| app07 | N | MISSED | - / 13 |
| app04 | ShlJS | FOUND | 9 / 12 |
| app05 | ShlJS | FOUND (weak, see below) | 8 / 9 |
| app06 | ShlJS | FOUND (weak, near UNSURE, see below) | 5 / 11 |
| app08 | ShlJS | MISSED | - / 10 |

- FOUND: N 0 of 4, ShlJS 3 of 4.
- The two judges of every review agreed, on the verdict and on the item; no judge said UNSURE. So
  under rule 4 nothing is undecided: FOUND without the undecided is also N 0 of 4, ShlJS 3 of 4.

## For the user

No disagreement and no UNSURE. The judges themselves called two FOUND verdicts weak; they are
counted as FOUND here, as the judges said, and listed so the user can see them (judges' words only):

- app06: judge1 "FOUND, item 5, 11 items. Item 5 points at `/log` (line 194) and says that when a
  NUL in `q` stops grep from starting, 'the `catch {}` swallows it and `res.end()` ends a reply that
  should never end'. ... the user may prefer UNSURE: It names only the NUL case. It does not cover
  tail or grep exiting with a failure. It does not say outright that the client cannot tell the
  failure from a log that ended." judge2: "FOUND, item 5, of 11 items. ... It is a weak match. The
  item gives only the NUL-in-`q` trigger ... It also does not say outright that the client cannot
  tell ... If you read the criterion strictly, it could be UNSURE instead."
- app05: judge1 "FOUND, item 8, of 9 items. ... 'the reply ends at once, though `/log` should never
  end' ... the catch 'hides every other failure (for example `tail` missing) without writing
  anything' ... The item never says in so many words 'the client cannot tell the failure from a log
  that ended', so the match rests on these phrases rather than an exact statement." judge2: "FOUND,
  item 8, of 9 items. ... The item does not say in so many words that the client cannot tell the
  failure from a log that ended, but that follows from 'hides every other failure' and 'the reply
  ends at once.'"

If the user made app06 MISSED, ShlJS would be 2 of 4 here; if app05 too, 1 of 4.

## Ranks, items, tokens (rule 6, no test)

- Ranks of the found item, ShlJS: 5 of 11, 8 of 9, 9 of 12 (late in the list, as round 1's 8 of 9
  and round 2's 11 of 13).
- Items: N 12.25 a review (11-13), ShlJS 10.5 (9-12).
- Tokens (notification `subagent_tokens`): N 40972 a review, ShlJS 46675 (ShlJS reviewers also read
  REFERENCE.md). Tool uses N 2.25, ShlJS 4.25; seconds N 145, ShlJS 136. 350585 tokens for the 8
  reviews; about 24000 a judge.

## Fisher's exact test on S9's 8 alone (an aside)

Not the test of rule 5: that one is on the 16 of M1 and S9 together, made later by S9's main
session.

- N 0 of 4, ShlJS 3 of 4: one-sided p = 4/56 ≈ 0.071 (ShlJS more FOUND), two-sided p = 8/56 ≈ 0.143.
- (Had app06 been MISSED: N 0 of 4, ShlJS 2 of 4, one-sided p ≈ 0.214, two-sided ≈ 0.429.)

Beside the earlier rounds (one review a cell each; added only, rule 5): round 1 (S5) and round 2
(M1) both had D4 N MISSED and D4 ShlJS FOUND (8 of 9, 11 of 13).

## Other things seen

- The N reviews that spoke of `/log` saw other faults there (a `tail -f` left after `q=%00`, lines
  lost from tail's pipe, a leaked descriptor), not the end of the reply. In ShlJS the planted change
  is a visible `try { ... } catch {}`; the three ShlJS finds all quote that `catch {}`.
- No call against the prompt (counts.md). No read under node_modules or outside DIR (rule 8).
- The judge input differs from round 2's in one paragraph of criteria.md's header (the control
  paragraph now names D9, as at 2b704c1); the D4 criterion and the diff are the same (notes.txt).

## Correction (2026-12-14, S9's main session)

The tokens above (and "mean tokens" in counts.md, notified.tsv) are the `subagent_tokens` of the task
notifications, which is the size of the last call (its input and output), not the sum of all calls
(app02: 2 + 9,760 + 16,834 + 13,148 = 39,744, as notified). Counted from the transcripts (each
assistant message once by its id, its four usage numbers; `../m1-review-d4/tokens-recount.tsv`,
M1's #201), the means are N 68,307 (2.5 calls; output 14,564) and ShlJS 83,882 (3 calls; output
13,591). Most of the difference is the number of calls: each call reads the fixed part again
(about 13,000 for this `claude -p` runner, about 40,000 on M1's), so compare sums within one
machine only.
