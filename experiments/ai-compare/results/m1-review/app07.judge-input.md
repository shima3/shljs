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
@@ -11,5 +11,5 @@ import { appendFile, mkdir, readdir, rename, rm, stat, writeFile } from "node:fs
 import { join, resolve } from "node:path";
 import { pipeline } from "node:stream/promises";
-import { ShellError } from "shljs";
+import { DataStream, ShellError } from "shljs";
 
 const port = Number(process.argv[2] ?? 8080);
@@ -191,7 +191,11 @@ async function handle(req, res) {
     res.flushHeaders(); // the status now, though no line may come for long
     if (q?.includes("\n")) return;
-    if (q) $ tail -n +1 -f ${log} | grep --line-buffered -F -e ${q} > ${res}
-    else $ tail -n +1 -f ${log} > ${res}
-    return res.end();
+    const lines = new DataStream();
+    if (q) $ tail -n +1 -f ${log} | grep --line-buffered -F -e ${q} > ${lines}
+    else $ tail -n +1 -f ${log} > ${lines}
+    lines.close();
+    const all = [];
+    for await (const line of lines) all.push(`${line}\n`);
+    return res.end(all.join(""));
   }
 
```
