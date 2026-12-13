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
D9.

- **Lines:** `GET /search`, where grep is run and its lines are sent (N:
  the listeners of the response and of grep, with no "close" of the
  response; ShlJS: the data stream and the loop that writes its lines).
- **What:** when the client goes away (closes the page, stops the
  search), grep is not stopped: it runs on to its end, and a slow search
  leaves a process on the server. Nothing stops grep when the response
  closes: N has no "close" listener that kills it, and the loop of ShlJS
  looks at the client only when a line comes. A review that says only that the reply is not
  ended or that output is lost, with no word of grep running on, MISSED it.

## The diff of the mistake (base, then FILE; the line numbers are those of FILE after the +)

```diff
@@ -213,7 +213,4 @@ async function handle(req, res) {
       }
     });
-    res.on("close", () => {
-      if (child.exitCode === null) child.kill();
-    });
     // 1: nothing found. Else, or when grep cannot start, the reply is cut.
     child.on("error", () => res.destroy());
```
