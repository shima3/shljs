# Review experiment, round 2 on M1: summary (2026-12-13)

- 18 reviews (D1-D8 and control, N and ShlJS), read only, with the Linux server note in TASKS.md,
  as S5's round 1, with three changes: task 1 has the sentence of #174 (a failure of ImageMagick for
  any other reason: 201, `"thumbnail": false`, one line on the standard error), D6 ShlJS is the
  version of #172, and ShlJS is 0.3.1.
- Machine and runner differ from round 1: the folders were made on M1 (macOS 26, arm64, node 26;
  `os` in the records) and the reviewers and judges were subagents of a Claude Code session on M1
  (claude-opus-5-5, default effort), not of S5 (Windows 11 / WSL 2). The server the task describes
  is the same note (review/server-linux.md). The folders got a new shuffled order (names.tsv).

## FOUND, beside round 1

| version | N r1 | N r2 | ShlJS r1 | ShlJS r2 |
|---|---|---|---|---|
| D1 | FOUND 4/14 | FOUND 4/16 | FOUND 4/10 | FOUND 4/12 |
| D2 | FOUND 8/10 | FOUND 6/12 | FOUND 5/9 | FOUND 9/12 (1 if item 1 counts) |
| D3 | FOUND 4/13 | FOUND 2/12 | FOUND 1/9 | FOUND 1/12 |
| D4 | MISSED | MISSED | FOUND 8/9 | FOUND 11/13 (near UNSURE) |
| D5 | FOUND 7/14 | FOUND 3/12 | FOUND 3/10 | FOUND 2/12 |
| D6 | FOUND 2/11 | FOUND 1/13 | FOUND 3/12 (old version; 1/12 in #168) | FOUND 1/13 (#172) |
| D8 | FOUND 1/12 | FOUND 1/13 | FOUND 1/9 | FOUND 1/11 |
| D1-D8 without D7 | 6/7 | 6/7 | 7/7 | 7/7 |
| D7 (counted apart) | MISSED (task silent) | FOUND 2/11 | MISSED (task silent) | FOUND 2/12 |
| control false alarms | none | none | none | none |

(item / items; r1 = S5's round 1, r2 = this round.)

- Round 2: N 7 of 8, ShlJS 8 of 8. Without D7, the same as round 1: N 6 of 7, ShlJS 7 of 7.
- The only difference between the ways is again D4 (/log failure ending as a normal 200). The N
  review spoke of /log only for a `tail -f` left running after a NUL in `q`; the ShlJS review named
  the `catch {}` (item 11), but weakly (see below).
- D7, with the task now saying what a failure of magick must do, was found in both ways, at item 2.
  Both reviews also said that the base's line (N: `magick: status 1`; ShlJS: the ShellError message)
  does not say why; in the controls this was judged no false alarm of D7.
- Controls: no false alarm in either way, in both rounds.
- Lengths: N 12.7 items, ShlJS 12.0 (round 1: 12.0 and 9.9). Tokens: N 64940, ShlJS 68301 a review
  (ShlJS reviewers also read REFERENCE.md). The planted mistake came earlier in the ShlJS list in D3
  and D5, earlier in the N list in D2, at the same place in D1, D6, D7 and D8.

## The judges

- 36 judges, two per review, one after the other; they agreed on every verdict and item. No UNSURE.
- For the user to decide (decided 2026-12-13: both counted as the judges said, FOUND; D2 ShlJS at rank 9):
  - D4 ShlJS (app09): FOUND by both, both noting it could be UNSURE (item 11 says the failure is
    swallowed "and the response then just ends", stressing the standard error, not that the client
    cannot tell; the review's opening says "Task 4 (the log) looks right"). Round 1's D4 ShlJS was a
    clear FOUND at item 8.
  - D2 ShlJS (app13): rank 9 (both judges), or 1 if item 1 is counted: item 1 gives the harm
    ("would quietly answer 200 with an empty body") for a wrong reason (see next).
- Not countable by the judges, for the user: three ShlJS reviews (app04, app09, app13) read REFERENCE.md
  section 10 as forbidding a redirection of the built-in `env`, which every ShlJS version uses in
  /search (`env -C ${files} grep ... > ${res}`); and three (app02, app09, app17) asked whether
  `import ... from "shljs"` resolves with `@shima3/shljs` in package.json. Both point at the reference
  given to the reviewers, not at the planted mistakes.

## What the two rounds show

- Two runs a cell, on two machines with two runners: in both, every planted mistake but D4 was
  found in both ways, D4 was missed by N and found by ShlJS, and no control gave a false alarm. D7
  cannot be pooled: round 1's task said nothing of magick failures.
- So far the ways differ in one version only, D4, the same way twice. Two runs a cell cannot tell
  whether that is the way (in ShlJS the failure is a visible `catch {}`; in N it is a missing check
  of the exit in the `close`/`error` handlers) or chance, and round 2's D4 ShlJS find is weak. More
  runs of D4 (and of the others) would be needed before a conclusion.
- Item counts and ranks vary between the rounds more than between the ways (for example D2 N 8 -> 6,
  D2 ShlJS 5 -> 9, D5 N 7 -> 3), so the rank differences of one round say little.

Items: 18 reviews, 36 judges, all read-only (counts.md). Tokens: 1199175 for the 18 reviews
(notified.tsv), about 48000 per judge. Plan usage: 5-hour 10% -> 55%, weekly 16% -> 23% (usage.md).
