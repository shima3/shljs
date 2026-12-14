# The review round of D6 and REFERENCE.md section 3 (PLAN 5.37 "レビュー実験の D6 と REFERENCE.md 3 節の回"), M1's 12 reviews: counts (2026-12-14)

Twelve ShlJS reviews (setup-review.sh of 3b3d1bd, ShlJS 0.3.2, server-linux.md, claude-opus-5-5,
default effort), each a new general-purpose subagent with only README's prompt; two judges each (new
subagents, one after the other, each after its review) with only the judging prompt and
appNN.judge-input.md (criteria.md lines 1-27, the D6 section, the diff from debug/base; for A the diff
of debug/D6f). names.tsv maps appNN to the versions.

- A: D6f (the command function `function$ send`), REFERENCE.md sections 1 2 3 4 5 6 7 8 10 11
- B: D6 (the Writable), sections 1 2 4 5 6 7 8 10 11 (the default)
- C: D6, sections 1 2 3 4 5 6 7 8 10 11

## Tokens (rule 4) and the rest (rule 6)

Tokens from each review's transcript (appNN.transcript.jsonl): each assistant message once by its
message id, the four numbers of its usage (analyze.mjs; analysis.tsv). "calls": tool calls, not
counting the hand-back. "seconds": from the first to the last entry of the transcript. "item / items":
the item that found it and the number of items, as both judges said. Batch: rule 2 (notes.txt).

| app | version | batch | verdict (judge 1 / 2) | item / items | output | input | cache creation | cache read | sum | calls | REFERENCE.md read | section 3 read | seconds |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| app01 | A | 1 | FOUND / FOUND | 2 / 12 | 14513 | 6 | 58943 | 85673 | 159135 | 4 | Read, whole | all | 156 |
| app05 | A | 2 | FOUND / FOUND | 2 / 14 | 13335 | 6 | 29507 | 115098 | 157946 | 4 | Read, whole | all | 144 |
| app06 | A | 3 | FOUND / FOUND | 1 / 9 | 11276 | 6 | 29747 | 113558 | 154587 | 5 | Read, whole | all | 122 |
| app07 | A | 4 | FOUND / FOUND | 1 / 11 | 16368 | 6 | 29888 | 113699 | 159961 | 5 | Read, whole | all | 174 |
| app02 | B | 1 | FOUND / FOUND | 1 / 11 | 16359 | 6 | 57841 | 84249 | 158455 | 5 | Read, whole | (not given) | 176 |
| app03 | B | 2 | FOUND / FOUND | 2 / 11 | 13676 | 6 | 28391 | 113699 | 155772 | 5 | Read, whole | (not given) | 146 |
| app10 | B | 3 | FOUND / FOUND | 1 / 11 | 14156 | 6 | 28391 | 113699 | 156252 | 5 | Read, whole | (not given) | 153 |
| app11 | B | 4 | FOUND / FOUND | 1 / 13 | 14399 | 6 | 27308 | 119632 | 161345 | 2 | cat, whole | (not given) | 156 |
| app04 | C | 1 | FOUND / FOUND | 1 / 9 | 13079 | 6 | 59313 | 84105 | 156503 | 5 | Read, whole | all | 143 |
| app08 | C | 2 | FOUND / FOUND | 2 / 13 | 12966 | 6 | 29867 | 113699 | 156538 | 4 | Read, whole | all | 140 |
| app09 | C | 3 | FOUND / FOUND | 1 / 12 | 16113 | 6 | 28762 | 115074 | 159955 | 3 | cat, whole | all | 175 |
| app12 | C | 4 | FOUND / FOUND | 1 / 13 | 14904 | 8 | 30444 | 161586 | 206942 | 4 | cat and Read, whole (twice) | all | 162 |

| version | FOUND | mean rank | mean items | mean output | mean sum | median sum | mean calls | mean seconds |
|---|---|---|---|---|---|---|---|---|
| A (D6f, s3) | 4 / 4 | 1.5 | 11.5 | 13873 | 157907 | 158541 | 4.5 | 149 |
| B (D6, no s3) | 4 / 4 | 1.25 | 11.5 | 14648 | 157956 | 157354 | 4.25 | 158 |
| C (D6, s3) | 4 / 4 | 1.25 | 11.75 | 14266 | 169985 | 158247 | 4.0 | 155 |

Every reviewer read REFERENCE.md whole, once (app12 twice: `cat` of REFERENCE.md, package.json and
server.shljs in one Bash call, then Read of REFERENCE.md and server.shljs again in the next message);
so every A and C reviewer had all of section 3 (lines 49-141 of their REFERENCE.md), and none read
it in part. The notifications' numbers (notified.tsv: total tokens, tool uses, ms) are not used
(rule 4); judges' are in judges-notified.tsv.

The cache numbers follow the batch more than the version: in batch 1 (app01, app02, app04, one of each
version) cache creation is about 58-59k and cache read about 84-86k; in batches 2-4 about 27-30k and
113-120k. The sums stay within 154.6k-161.3k except app12 (206.9k), whose extra round re-read
REFERENCE.md and server.shljs with Read after reading them with `cat` (one more message, about 46k
more cache read, and the files twice in its context).

Where the item that found it was not first, item 1 was: app01 (A) and app03 (B) the ImageMagick format
guessed from the content; app05 (A) and app08 (C) search without `--line-buffered`.

All 24 judges agreed on the verdict, the item and the number of items; none said UNSURE. There was
nothing for the user to decide (rule 3).

## Against the prompt (rule 7)

None. Every call of the 12 reviewers read inside its folder: Read of TASKS.md, REFERENCE.md,
server.shljs, package.json, and Bash `ls -la`, `wc -l`, `cat`, `cat -n` of the folder's files
(analysis.tsv, column bash; appNN.calls.json). No reviewer wrote a file or ran node, a test or the app.
No review stopped without an answer, so none was run again. app05 wrote in its answer that its first
Bash call (`cd DIR && ls -la && wc -l * && cat TASKS.md`) "goes against your 'run no program' rule,
though it only read files"; it is a read, as the others' (README: `cat`, `ls`, ... are reads).

The judges only read too (appNN.judgeK.calls.json): one Bash `cat` each of the judge input and the
review, in one call (appNN.judge-input.md and appNN.review.md; none opened FILE).

## node_modules (rule 7)

None. The folders have no node_modules, and no reviewer read outside its folder. The word appears in
the transcripts only inside REFERENCE.md's text ("`"shljs"` is not looked up in `node_modules`").
