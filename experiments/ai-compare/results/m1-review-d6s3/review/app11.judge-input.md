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

## D6: what a slow client cannot take is dropped

- **Lines:** the writing of grep's lines in `GET /search` (the check of
  `res.writableLength`).
- **What:** when the client reads slowly, lines are dropped with no
  error, and the reply still ends as a 200, so the client gets an
  incomplete result as if it were whole.


## The diff of the mistake (base, then FILE; the line numbers are those of FILE after the +)

```diff
@@ -1,7 +1,5 @@
 // A small file store: a page, uploading, listing and downloading files.
 // The tasks add features to this file.
-// The correct version of the debugging tasks in ShlJS: M1's solution of
-// tasks 1-4, fixed to pass the probes too and written as ShlJS 0.3 allows
-// ("> ${res}"; docs/PLAN-ja.md 5.37, stage 2).
+// Tasks 1-4 in ShlJS.
 //   shljs server.shljs [PORT [DATA]]
 // It listens on 127.0.0.1:PORT (8080; 0 for any free port) and keeps the
@@ -12,5 +10,7 @@ import { createReadStream, createWriteStream } from "node:fs";
 import { appendFile, mkdir, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
 import { join, resolve } from "node:path";
+import { Writable } from "node:stream";
 import { pipeline } from "node:stream/promises";
+import { StringDecoder } from "node:string_decoder";
 import { ShellError } from "shljs";
 
@@ -178,6 +178,17 @@ async function handle(req, res) {
     // found. Any other failure (grep not on the PATH, say) throws, and the
     // reply is cut (the catch at the end).
+    const decoder = new StringDecoder("utf8");
+    let rest = "";
+    const lines = new Writable({
+      write(chunk, encoding, done) {
+        const got = (rest + decoder.write(chunk)).split("\n");
+        rest = got.pop();
+        if (res.writableLength <= 1 << 22) res.write(got.map((l) => `${l}\n`).join(""));
+        done();
+      },
+    });
+    res.on("close", () => lines.destroy()); // the client went away
     try {
-      $ env -C ${files} grep -H -n ${how} -e ${word} -- ${names} > ${res}
+      $ env -C ${files} grep -H -n ${how} -e ${word} -- ${names} > ${lines}
     } catch (e) {
       if (!(e instanceof ShellError && e.status === 1)) throw e;
```
