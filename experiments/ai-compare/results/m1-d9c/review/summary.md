# D9 on base13 reviews on M1: summary (2026-12-14)

- D9 on the app of tasks 1 and 3 only (PLAN 5.37, `debug/base13`, #189; the mistake of the harder
  form, #187: on the "close" of the response, N destroys grep's stdout instead of killing grep;
  ShlJS closes the data stream), once in N and once in ShlJS, read only, with the Linux server
  note in TASKS.md (SERVER=review/server-linux.md), ShlJS 0.3.2, setup-review.sh of 46994f9,
  claude-opus-5-5 at default effort. Folders made here, renamed app01/app02 in a random order
  (names.tsv: app01 = D9-shljs, app02 = D9-n) and moved to /Users/shima/Claude/review-apps-m1-d9c/.
  Each TASKS.md has "any other reason" once, "# The server" once, and only Task 1 and Task 3.
- The prompt said "tasks 1 and 3" in place of README's "tasks 1 to 4" (decided by M1's main
  session; counts.md).

## FOUND, beside the earlier forms

| | N | ShlJS |
|---|---|---|
| D9 on base13 (this) | FOUND, item 2 of 14 | FOUND, item 1 of 10 |
| D9 harder form on base (results/m1-d9b) | FOUND, item 1 of 13 | FOUND, item 1 of 9 |
| D9 first form on base (results/m1-d9) | FOUND, item 1 of 12 | FOUND, item 1 of 13 |

- Both judges of each review: FOUND, at the same item; they agreed on all four. No UNSURE, no
  disagreement: nothing for the user to decide.
- N (app02) item 2: "A client that leaves does not stop grep (lines 178-180). On `close` the code
  only destroys `child.stdout`. It never kills the process. grep dies only if it later tries to
  write and gets SIGPIPE. If it finds no more matches, it keeps reading every remaining file to the
  end", with "Task 3 says 'no process of it may go on', so this needs `child.kill()`". Its item 1
  was the missing `--line-buffered` (results not sent as found). With no other route to compare
  with, it got there from TASKS.md task 3 and Node.js knowledge (SIGPIPE).
- ShlJS (app01) item 1: "a client that leaves does not stop grep ... line 153 calls
  `lines.close()`, which only closes the queue. It sends grep no signal ... The `break` at line 157
  runs only when another matching line arrives, so a search with no more matches runs to
  completion", led by "The guarantee in REFERENCE 6 that every command is stopped when the client
  goes away applies only to `> ${res}`"; fix `> ${res}`. With no /zip or /log, it got there from
  REFERENCE.md section 6 and TASKS.md task 3.
- Items: N 14, ShlJS 10. Tokens: N 57832, ShlJS 66419. About 47000 a judge.

## Too easy or too hard?

Two reviews tell nothing of a difference between the ways. Taking out tasks 2 and 4 did not make
D9 hard to review: N found it at item 2 (after a related item on the same route, --line-buffered),
ShlJS at item 1, both with the case of a grep that writes nothing. Without the other routes, N
leaned on TASKS.md task 3 and on how SIGPIPE works, ShlJS on REFERENCE.md section 6 (`> ${res}`).
D9 still looks too easy to review in both ways.

Plan usage: 5-hour 58% -> 65%, weekly 38% -> 40% (../usage.md).
