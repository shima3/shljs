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
D9, and changed for each new form of D9 before any review of it. The
reviews of the earlier forms (`results/m1-d9`, `m1-d9b`, `m1-d9c`) were
judged by the texts of their time (git history). D9's app has tasks 1
and 3 only (`debug/base13`): give the judge the diff from `base13`, not
from `base` or `control`.

- **Lines:** `GET /search`, the listener that stops grep (N: the one that
  kills grep; ShlJS: the one that destroys the writable stream that grep
  writes into).
- **What:** the listener is on the "finish" of the response, which comes
  only when the reply has been sent to its end, not on its "close", which
  comes when the client goes away too. When the client goes away
  (closes the page, stops the search), grep is not stopped: it runs on,
  or is held when its output is not read, and leaves a process on the
  server. A review that names the wrong event, or says that grep is not
  stopped when the client goes away, FOUND it. One that says only that
  the reply is not ended or that output is lost, with no word of grep
  running on, MISSED it.

## The diff of the mistake (base, then FILE; the line numbers are those of FILE after the +)

```diff
@@ -1,6 +1,5 @@
 // A small file store: a page, uploading, listing and downloading files.
 // The tasks add features to this file.
-// The correct version of D9 in ShlJS: base with tasks 1 and 3 only
-// (docs/PLAN-ja.md 5.37).
+// Tasks 1 and 3 in ShlJS.
 //   shljs server.shljs [PORT [DATA]]
 // It listens on 127.0.0.1:PORT (8080; 0 for any free port) and keeps the
@@ -11,5 +10,7 @@ import { createReadStream, createWriteStream } from "node:fs";
 import { mkdir, readdir, rename, rm, stat } from "node:fs/promises";
 import { join, resolve } from "node:path";
+import { Writable } from "node:stream";
 import { pipeline } from "node:stream/promises";
+import { StringDecoder } from "node:string_decoder";
 import { ShellError } from "shljs";
 
@@ -151,6 +152,17 @@ async function handle(req, res) {
     // found. Any other failure (grep not on the PATH, say) throws, and the
     // reply is cut (the catch at the end).
+    const decoder = new StringDecoder("utf8");
+    let rest = "";
+    const lines = new Writable({
+      write(chunk, encoding, done) {
+        const got = (rest + decoder.write(chunk)).split("\n");
+        rest = got.pop();
+        if (res.write(got.map((l) => `${l}\n`).join(""))) done();
+        else res.once("drain", () => done());
+      },
+    });
+    res.on("finish", () => lines.destroy());
     try {
-      $ env -C ${files} grep -H -n ${how} -e ${word} -- ${names} > ${res}
+      $ env -C ${files} grep -H -n ${how} -e ${word} -- ${names} > ${lines}
     } catch (e) {
       if (!(e instanceof ShellError && e.status === 1)) throw e;
```
