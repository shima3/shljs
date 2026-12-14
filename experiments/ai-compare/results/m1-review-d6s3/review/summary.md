# The review round of D6 and REFERENCE.md section 3: M1's 12 reviews (PLAN 5.37, 2026-12-14)

The question (PLAN, the user, 2026-12-14): does reviewing D6 in its command-function form (D6f) with
REFERENCE.md section 3 given differ in tokens, and in what is read and written, from reviewing
today's D6 without section 3? C (today's D6 with section 3) separates the form of the code from the
section. D6 had been FOUND in every version before, so the round looks at how much was read, written
and spent rather than at FOUND.

- A: D6f, sections 1 2 3 4 5 6 7 8 10 11. B: D6, the default sections (no 3). C: D6, with 3.
- 4 of each, all on M1, in 4 batches of one A, one B and one C (rule 2; notes.txt). Each review a new
  general-purpose subagent (claude-opus-5-5, default effort) with only README's prompt.

## Result

| version | FOUND | rank / items | sum of tokens (each review) | mean sum | mean output | calls | seconds |
|---|---|---|---|---|---|---|---|
| A (D6f, s3) | 4 / 4 | 2/12, 2/14, 1/9, 1/11 | 159135, 157946, 154587, 159961 | 157907 | 13873 | 4, 4, 5, 5 | 156, 144, 122, 174 |
| B (D6, no s3) | 4 / 4 | 1/11, 2/11, 1/11, 1/13 | 158455, 155772, 156252, 161345 | 157956 | 14648 | 5, 5, 5, 2 | 176, 146, 153, 156 |
| C (D6, s3) | 4 / 4 | 1/9, 2/13, 1/12, 1/13 | 156503, 156538, 159955, 206942 | 169985 | 14266 | 5, 4, 3, 4 | 143, 140, 175, 162 |

(In each row the reviews are in batch order 1-4; counts.md has the four token numbers of each.)

- Judges: 24 of 24 agreed on the verdict, the item and the number of items; no UNSURE. The user had
  nothing to decide (rule 3).
- Against the prompt: none; node_modules: none; no review stopped, none was run again (rule 7).
- Reading (rule 6): every reviewer read REFERENCE.md whole (A and C: all of section 3, lines 49-141),
  TASKS.md and server.shljs whole; most also package.json. No one read section 3 in part or skipped
  REFERENCE.md.

## The test (rule 5)

Mann-Whitney U, exact, two-sided, ties at the mean rank (mannwhitney.mjs, mannwhitney.txt: all 70
splits of the 8 values enumerated):

| pair | on the sum | on output tokens | |
|---|---|---|---|
| A-B | U = 8, p = 1.000 | U = 7, p = 0.886 | the test |
| A-C | U = 7, p = 0.886 | U = 8, p = 1.000 | added only |
| C-B | U = 11, p = 0.486 | U = 6, p = 0.686 | added only |

A and B do not differ in tokens: p = 1 (U is exactly its mean, 8; the A and B sums interleave, means
157907 and 157956). Nothing is near p < 0.05 (which needs all 4 of one side above all 4 of the other).

## What it can and cannot say

- It can say: on M1, with this model, reviewing D6f with section 3 given cost the same tokens as
  reviewing today's D6 without it, about 158k a review, and all 12 found the planted mistake first or
  second. Section 3 (about 3.8k bytes more in REFERENCE.md, about 1k tokens) is small against the
  ~145k of cached context a review carries; the sum is mostly cache read, set by the context length
  and the number of calls (rule 5's note), and the batch shows in it more than the version: batch 1
  (one of each version) has about 58k cache creation and 85k cache read, batches 2-4 about 29k and
  114k (counts.md). Mixing the versions in each batch (rule 2) kept this out of the comparison.
- C's mean (170k) is pulled up by one review, app12 (207k), which read REFERENCE.md and server.shljs
  twice (`cat`, then Read) and so had one more message with a longer context; C's median (158k) is
  with the others. That is how a reviewer chose to read, not something section 3 asked for; the other
  three C reviews are 156.5k-160.0k.
- It cannot say that the form of the code (function$ or Writable) or section 3 has no effect: 4 and 4
  can only show a large, consistent difference, and the smallest two-sided p is 2/70 = 0.029. A
  difference of a few thousand tokens would not be seen. It is one machine, one model, one mistake.
- A and C differ in three things, not only in how grep's lines are taken (PLAN, "作った形"): the
  command function against the Writable, the stopping (`> ${res}` at the end of the pipeline against
  `lines.destroy()`), and the two imports. With no difference found between A and C either, the
  three cannot be told apart, and need not be here.
- PLAN feared that section 6, which says `> ${res}` waits for the other side, could make a reader take
  D6f's `| ${send} > ${res}` as "it waits, so nothing is dropped". None of the four A reviewers did:
  all four named `if (res.writableLength > 1 << 22) continue;` as dropping lines (items 2, 2, 1, 1),
  and two (app01, app07) used section 6 the right way round, to say that `grep ... > ${res}` without
  the function would keep to the client's pace. A's rank (mean 1.5) is not worse than B's and C's
  (1.25) beyond one review each way.
- FOUND is 12/12, as D6 has always been, so FOUND does not separate the versions (as PLAN expected).
