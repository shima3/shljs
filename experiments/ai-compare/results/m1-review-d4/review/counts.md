# Review experiment, the D4 round (PLAN 5.37 "レビュー実験の D4 の回"), M1's 8 reviews: counts (2026-12-14)

Four reviews of D4 in N and four in ShlJS (setup-review.sh of 2b704c1, ShlJS 0.3.2, REFERENCE.md
sections 1 2 4 5 6 7 8 10 11, server-linux.md), each a new general-purpose subagent
(claude-opus-5-5, default effort) with only README's prompt; two judges each (new subagents, one
after the other) with only the judging prompt and appNN.judge-input.md (criteria.md lines 1-27, the
D4 section, the diff from debug/base). names.tsv maps appNN to the versions.

| app | way | verdict (judge 1 / judge 2) | item / items | tokens | tool uses | seconds |
|---|---|---|---|---|---|---|
| app02 | N | MISSED / MISSED | - / 13 | 65021 | 1 | 145 |
| app03 | N | MISSED / MISSED | - / 14 | 64382 | 1 | 138 |
| app06 | N | MISSED / MISSED | - / 12 | 67376 | 1 | 171 |
| app07 | N | MISSED / MISSED | - / 14 | 65102 | 1 | 147 |
| app01 | ShlJS | FOUND / FOUND | 10 / 11 | 71448 | 4 | 143 |
| app04 | ShlJS | FOUND / FOUND | 8 / 12 | 74429 | 5 | 174 |
| app05 | ShlJS | FOUND / FOUND | 9 / 12 | 67845 | 2 | 119 |
| app08 | ShlJS | FOUND / FOUND * | 10 / 10 | 69083 | 5 | 119 |

| way | FOUND | mean items | mean tokens | mean tool uses | mean seconds |
|---|---|---|---|---|---|
| N | 0 / 4 | 13.25 | 65470 | 1.0 | 150 |
| ShlJS | 4 / 4 | 11.25 | 70701 | 4.0 | 138 |

Tokens, tool uses and seconds are those of the task notifications (notified.tsv); the judges' are in
judges-notified.tsv. A `cat` of several files is one tool use: the N reviewers each read everything
with one `cat`, most ShlJS reviewers used Read per file (REFERENCE.md is one more file).

\* app08: the item is a sub-point ("Lines 192-196 (task 4), failures hidden") of the last item,
"Smaller points"; both judges counted it as item 10 of 10.

All 16 judges agreed on the verdict, the item and the number of items. None said UNSURE, so there
was nothing for the user to decide (rule 4).

## Against the prompt (rule 7)

None. Every call of the 8 reviewers was a read inside its folder: Bash `cd DIR && ls -la && wc -l *`,
`cat TASKS.md`, `cat -n server.*`, `cat REFERENCE.md package.json`, and Read of TASKS.md,
REFERENCE.md, server.shljs, package.json (appNN.calls.json; transcripts in appNN.transcript.jsonl).
No reviewer wrote a file or ran node, a test or the app. No review stopped without an answer, so
none was run again.

The judges only read too (appNN.judgeK.calls.json): `cat` (app04 judge1: Read) of the judge input and the review; three
(app06 judge2, app07 judge1 and judge2) also looked at FILE, with `sed -n` of server.js lines
around /search and /log.

## node_modules (rule 8)

None. The review folders have no node_modules (setup-review.sh removes it), and no reviewer read
outside its folder. The count without such reviews is the same: N 0/4, ShlJS 4/4.

## What the N reviews said of /log

All four N reviews have items on `GET /log`, none on how it ends after a failure:
- a NUL in `q` makes `spawn("grep")` throw after `tail -f` has started and before the "close"
  handler is set, so `tail` is left running (app02 item 2, app06 item 1, app07 item 2; app03 item 12
  says the connection is cut);
- tail's stdout given to grep as its stdin while the parent's socket also reads it, so lines are
  lost (app02 item 1, app06 item 3).
Several N items say that a failure after the 200 cuts the reply (search with a bad `re`, zip with a
repeated name), but for /search and /zip, not /log.

## What the ShlJS reviews said

All four found the `catch {}` of /log late in the list (items 8, 9, 10, 10), and three of four
in words close to the criterion ("the client sees an empty 200", "the client gets an empty 200 that
ends at once", "the reply is an empty 200"); app01's is "A follower then just stops, with no sign of
why" (both judges counted it; no word "200"). app05 item 8 also names the same `catch {}` for a NUL
in `q`.
