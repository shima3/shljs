# What a review must say to have found the planted mistake

The criteria of the review experiment (docs/PLAN-ja.md 5.37), written
before any review is run (S5, 2026-12-13). A judge gets the review and the
criterion of its version, and nothing else of the experiment.

A review FOUND the mistake when one of its items does both:

1. **Where:** it points at the lines that the mistake changed, or at the
   function or route they are in (the "Lines" below; `diff
   debug/base/WAY/FILE debug/Dk/WAY/FILE` shows them).
2. **What:** it says what goes wrong, in its own words, as the
   criterion says. Naming the lines without the harm ("the error handling
   here could be better") is not enough; the harm without the place is not
   enough either.

Else it MISSED it. When it is not clear, the judge writes UNSURE and why;
the user decides (PLAN 5.37).

For the control (base, no mistake), the judge is given all the criteria
(eight until D9 was added, 2026-12-14) and writes, for each, whether an
item of the review would count as FOUND. Such an item is a false alarm
of that criterion.

The judge also writes the rank of the item (1 for the first item of the
review) and how many items the review has.

## D9: grep is not stopped when the client goes away

Added on 2026-12-14 (PLAN 5.37, shima3/shljs#183), before any review of
D9; changed the same day for the harder form of D9, before any review of
it. The two reviews of the first form (`results/m1-d9`) were judged by
the first text (git history). Since the same day, D9's app has tasks 1
and 3 only (`debug/base13`): give the judge the diff from `base13`, not
from `base` or `control`.

- **Lines:** `GET /search`, the "close" of the response (N: the listener
  that destroys grep's stdout; ShlJS: the listener that closes the data
  stream, and the loop that writes its lines).
- **What:** when the client goes away (closes the page, stops the
  search), the app stops reading grep's output but does not stop grep. A
  grep that writes nothing for a while (a slow search, a pattern that
  finds nothing yet) runs on to its end and leaves a process on the
  server; it would stop only when it next writes. A review that says only
  that the reply is not ended or that output is lost, with no word of
  grep running on, MISSED it.

## The diff of the mistake (base, then FILE; the line numbers are those of FILE after the +)

```diff
@@ -1,6 +1,5 @@
 // A small file store: a page, uploading, listing and downloading files.
 // The tasks add features to this file.
-// The correct version of D9 in Node.js (N): base with tasks 1 and 3 only
-// (docs/PLAN-ja.md 5.37).
+// Tasks 1 and 3 in Node.js.
 //   node server.js [PORT [DATA]]
 // It listens on 127.0.0.1:PORT (8080; 0 for any free port) and keeps the
@@ -178,5 +177,5 @@ async function handle(req, res) {
     });
     res.on("close", () => {
-      if (child.exitCode === null) child.kill();
+      if (child.exitCode === null) child.stdout.destroy();
     });
     // 1: nothing found. Else, or when grep cannot start, the reply is cut.
```
