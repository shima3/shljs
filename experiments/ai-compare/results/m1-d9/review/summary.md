# D9 reviews on M1: summary (2026-12-14)

- D9 (PLAN 5.37, #182-#184: grep left running when the client goes away), once in N and once in
  ShlJS, read only, with the Linux server note in TASKS.md (SERVER=review/server-linux.md), ShlJS
  0.3.2, setup-review.sh of 1fe00f7, claude-opus-5-5 at default effort. Folders made here, renamed
  app01/app02 in a random order (names.tsv: app01 = D9-shljs, app02 = D9-n) and moved to
  /Users/shima/Claude/review-apps-m1-d9/. Each TASKS.md has "any other reason" once and
  "# The server" once.
- ShlJS is the version of #165 (PLAN 5.37, D9, form 1: a DataStream and a loop that looks at
  `res.destroyed` only when a line comes).

## FOUND

| | N | ShlJS |
|---|---|---|
| D9 | FOUND, item 1 of 12 | FOUND, item 1 of 13 |

- Both judges of each review: FOUND at item 1; they agreed on all four. No UNSURE, no disagreement:
  nothing for the user to decide.
- N (app02) item 1: "`/search` never stops grep when the client goes away ... no `res.on("close")`
  that kills the child; `send()` and `/log` both have one". It compared with the other routes.
- ShlJS (app01) item 1: "grep keeps running after the client goes away. The only check ... runs
  only when grep sends another line. Nothing listens for `res` closing", with the base's
  `> ${res}` as the fix. The same reviewer wrote of /log that `> ${res}` stops the processes when
  the client leaves, which is likely what pointed it here.
- Items: N 12, ShlJS 13. Tokens: N 64592, ShlJS 69192 (round 2's means: 64940 and 68301). About
  47000 a judge.

## Too easy or too hard?

Two reviews tell nothing of a difference between the ways. Both found D9 as their first item, with
the place and the harm, so D9 looks easy to review, in both ways: in N the route lacks the
"close" listener that the two other routes of the same file have; in ShlJS the base's `> ${res}`
of /log is beside the data stream of /search. If more runs give the same, D9 will not tell the
ways apart in the review experiment (as D6 and D8 did not, found at item 1 in both ways and both
rounds).

Plan usage: 5-hour 19% -> 26%, weekly 32% -> 33% (../usage.md).
