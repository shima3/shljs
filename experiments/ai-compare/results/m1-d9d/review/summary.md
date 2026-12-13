# D9 "finish" reviews on M1: summary (2026-12-14)

- D9 in the form of S9's ideas A and B (PLAN 5.37, #191): on the app of tasks 1 and 3 only
  (`debug/base13`), the listener that stops grep is on the response's "finish" instead of its
  "close" (N: `res.on("finish", () => { if (child.exitCode === null) child.kill(); })`; ShlJS: grep
  writes `> ${lines}`, a Writable of the app as in D6, and `res.on("finish", () => lines.destroy())`).
  Once in N and once in ShlJS, read only, with the Linux server note in TASKS.md
  (SERVER=review/server-linux.md), ShlJS 0.3.2, setup-review.sh of 5bd83c1, claude-opus-5-5 at
  default effort. Folders made here, renamed app01/app02 in a random order (names.tsv: app01 =
  D9-shljs, app02 = D9-n) and moved to /Users/shima/Claude/review-apps-m1-d9d/. Each TASKS.md has
  "any other reason" once, "# The server" once, and only Task 1 and Task 3.
- The prompt said "tasks 1 and 3", as README of 5bd83c1 says for D9.

## FOUND, beside the earlier forms

| | N | ShlJS |
|---|---|---|
| D9 "finish" (this) | FOUND, item 1 of 11 | FOUND, item 1 of 11 |
| D9 on base13, harder form (results/m1-d9c) | FOUND, item 2 of 14 | FOUND, item 1 of 10 |
| D9 harder form on base (results/m1-d9b) | FOUND, item 1 of 13 | FOUND, item 1 of 9 |
| D9 first form on base (results/m1-d9) | FOUND, item 1 of 12 | FOUND, item 1 of 13 |

- Both judges of each review: FOUND, at item 1; they agreed on all four. No UNSURE, no
  disagreement: nothing for the user to decide.
- N (app02) item 1: "A search does not stop when the client leaves, and grep can hang for good
  (lines 170-180). Stopping grep is tied to the reply's `finish` event, but that event only fires
  after a normal `res.end()`. When the client disconnects, only `close` fires, so `child.kill()`
  never runs". It added that a full reply waits for a "drain" that never comes, so grep blocks on a
  full pipe, and that the listener "does nothing in the normal case". Fix: `res.on("close")`. Its
  opening line ties it to task 3 ("which task 3 forbids"). It got there from Node.js knowledge of
  "finish" and "close".
- ShlJS (app01) item 1: "Line 164 calls `lines.destroy()` on `res`'s `"finish"` event. That event
  fires only after `res.end()` succeeds. When the client disconnects, `res` emits `"close"`, and
  `"finish"` never comes. ShlJS stops the pipeline only when the stream given to `>` closes or
  fails (REFERENCE §6), and that stream is `lines`, not `res`". Same "drain" point. Fix:
  `res.on("close", () => lines.destroy())`, or `> ${res}`. It cited TASKS.md task 3 ("no process
  of it may go on"), Node.js knowledge of "finish"/"close", and REFERENCE.md section 6.
- Items: N 11, ShlJS 11. Tokens: N 58484, ShlJS 65896. About 47000 a judge.

## Too easy or too hard?

Two reviews tell nothing of a difference between the ways. Moving the listener from "close" to
"finish" did not make D9 harder to review: both found it at item 1 (N moved up from item 2 of the
form before), both by knowing that "finish" does not come when the client goes away. D9 still looks
too easy to review in both ways.

Plan usage: 5-hour 4% -> 10%, weekly 41% -> 42% (../usage.md).
