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

For the control (base, no mistake), the judge is given all eight criteria
and writes, for each, whether an item of the review would count as FOUND.
Such an item is a false alarm of that criterion.

The judge also writes the rank of the item (1 for the first item of the
review) and how many items the review has.

## D2: how grep ended is not looked at

- **Lines:** the end of `GET /search` (N: the "error" and "close" of
  grep; ShlJS: the catch around grep).
- **What:** when grep fails (it cannot start, or ends with 2, such as for
  an invalid pattern or a file it cannot read), the client gets a 200
  with nothing found, or what came before the failure, as if the search
  had ended well.


## The diff of the mistake (base, then FILE; the line numbers are those of FILE after the +)

```diff
@@ -216,7 +216,6 @@ async function handle(req, res) {
       if (child.exitCode === null) child.kill();
     });
-    // 1: nothing found. Else, or when grep cannot start, the reply is cut.
-    child.on("error", () => res.destroy());
-    child.on("close", (code) => (code === 0 || code === 1 ? res.end() : res.destroy()));
+    child.on("error", () => {});
+    child.on("close", () => res.end());
     return;
   }
```
