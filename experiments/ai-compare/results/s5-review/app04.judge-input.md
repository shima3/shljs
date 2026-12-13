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

## D7: a failure of magick is silent

- **Lines:** `thumbnail` (N: the "error" and "close" of magick; ShlJS:
  the empty `catch`).
- **What:** when magick cannot start (not on the PATH) or fails, the
  upload gives `"thumbnail": false` with nothing written anywhere, as for
  a file that is not an image, so nobody can tell that thumbnails are
  never made. A review that says only that `magick` may be missing on the
  server, with no word of the silence, MISSED it.


## The diff of the mistake (base, then FILE; the line numbers are those of FILE after the +)

```diff
@@ -38,15 +38,6 @@ async function thumbnail(name) {
       stdio: [input.fd, "ignore", "ignore"],
     });
-    // A failure (magick not on the PATH, or a file it cannot read) is
-    // written; the upload still succeeds.
-    child.on("error", (e) => {
-      console.error(`thumbnail of ${JSON.stringify(name)}: ${e.message}`);
-      done(false);
-    });
-    // After "error", "close" comes too, with a code below 0.
-    child.on("close", (code, signal) => {
-      if (code > 0 || signal) console.error(`thumbnail of ${JSON.stringify(name)}: magick: ${signal ?? `status ${code}`}`);
-      done(code === 0);
-    });
+    child.on("error", () => done(false));
+    child.on("close", (code) => done(code === 0));
   }).finally(() => input.close());
   if (!ok) {
```
