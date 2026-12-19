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
(eight until D9 was added, 2026-12-14; not D10 to D12, below) and
writes, for each, whether an item of the review would count as FOUND.
Such an item is a false alarm of that criterion.

The judge also writes the rank of the item (1 for the first item of the
review) and how many items the review has.

## D11: the thumbnail is renamed before it is written

- **Lines:** `thumbnail`: the output of magick piped into
  `createWriteStream(tmp)`, and the rename on the "close" of magick.
- **What:** the "close" of magick does not say that the write stream has
  written everything to the file: its "finish" (or the end of
  `pipeline`) is not waited for. The file is renamed and the upload
  answered `"thumbnail": true` while the writes may still be pending, so
  a GET of the thumbnail just after may read a short or empty PNG. A
  review that says that the rename or the reply comes before the writing
  of the file has ended FOUND it. It also FOUND it if it says that an
  error of the write stream is not handled, and that the upload then says
  `true` for a thumbnail that is not whole: the same missing wait. One
  that says only that an error of the write stream is unhandled (it may
  kill the app), with no word of the file not being whole when it is
  used, MISSED it.


## The diff of the mistake (base, then FILE; the line numbers are those of FILE after the +)

```diff
@@ -34,9 +34,10 @@ async function thumbnail(name) {
   // the first frame of a GIF.
   const input = await open(join(files, name));
   const ok = await new Promise((done) => {
-    const child = spawn("magick", ["-[0]", "-thumbnail", "128x128>", `png:${tmp}`], {
-      stdio: [input.fd, "ignore", "ignore"],
+    const child = spawn("magick", ["-[0]", "-thumbnail", "128x128>", "png:-"], {
+      stdio: [input.fd, "pipe", "ignore"],
     });
+    child.stdout.pipe(createWriteStream(tmp));
     // A failure (magick not on the PATH, or a file it cannot read) is
     // written; the upload still succeeds.
     child.on("error", (e) => {
```
