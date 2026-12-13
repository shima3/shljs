# Harder D9 reviews on M1: summary (2026-12-14)

- D9 in its harder form (PLAN 5.37, #187: on the "close" of the response, N destroys grep's stdout
  instead of killing grep; ShlJS closes the data stream), once in N and once in ShlJS, read only,
  with the Linux server note in TASKS.md (SERVER=review/server-linux.md), ShlJS 0.3.2,
  setup-review.sh of 9bfff6c, claude-opus-5-5 at default effort. Folders made here, renamed
  app01/app02 in a random order (names.tsv: app01 = D9-shljs, app02 = D9-n, the same as the first
  form's by chance) and moved to /Users/shima/Claude/review-apps-m1-d9b/. Each TASKS.md has "any
  other reason" once and "# The server" once.

## FOUND, beside the first form

| | N | ShlJS |
|---|---|---|
| D9 harder form (this) | FOUND, item 1 of 13 | FOUND, item 1 of 9 |
| D9 first form (results/m1-d9) | FOUND, item 1 of 12 | FOUND, item 1 of 13 |

- Both judges of each review: FOUND at item 1; they agreed on all four. No UNSURE, no
  disagreement: nothing for the user to decide.
- N (app02) item 1: "`/search` does not stop `grep` when the client goes away (line 216) ... only
  destroys `child.stdout` and never kills `grep` ... only dies from SIGPIPE when it next writes a
  match ... It should call `child.kill()`, as `send()` does on line 70." It compared with the
  other route, as the first form's review did.
- ShlJS (app01) item 1: "grep keeps running after the client goes away ... line 179 only calls
  `lines.close()`. Nothing kills grep ... worst when it is finding nothing, so it writes nothing
  that could fail", with "REFERENCE.md section 6 only promises that a pipeline is stopped when it
  writes to a writable stream that closes" and the fix `> ${res}` "as `/log` and `/zip` already
  do". Its opening says that /zip and /log stop their commands through `> ${res}`.
- Items: N 13, ShlJS 9. Tokens: N 63294, ShlJS 68654 (first form 64592 and 69192). About 46600 a
  judge.

## Too easy or too hard?

Two reviews tell nothing of a difference between the ways. The harder form did not make it harder
to review: both reviews found it as their first item, with the place, the harm and the case of a
grep that writes nothing (the very case the hidden test makes), as with the first form. The
listener that "looks right" did not hide it: each reviewer set it beside the other routes (N's
`child.kill()` in `send()`, ShlJS's `> ${res}` of /zip and /log). So D9 still looks too easy to
review in both ways; it will not tell the ways apart in the review experiment unless more runs
differ.

Plan usage: 5-hour 39% -> 45%, weekly 35% -> 36% (../usage.md).
