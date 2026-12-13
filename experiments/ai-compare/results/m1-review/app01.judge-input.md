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

## D8: the log is sent only when it ends

- **Lines:** `GET /log`: the output of tail (and grep) is collected, and
  written when it ends.
- **What:** `tail -f` never ends, so the client gets nothing (or gets it
  only when the connection ends).

## The diff of the mistake (base, then FILE; the line numbers are those of FILE after the +)

```diff
@@ -243,9 +243,11 @@ async function handle(req, res) {
       if (outEnded && ended === children.length && !res.destroyed && !res.writableEnded) res.end();
     };
+    const chunks = [];
+    out.on("data", (c) => chunks.push(c));
     out.on("end", () => {
+      res.write(Buffer.concat(chunks));
       outEnded = true;
       finish();
     });
-    out.pipe(res, { end: false });
     // A command that cannot start (not on the PATH) stops the others and
     // cuts the reply.
```
