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

## D4: a failure of the log's commands ends the reply as a 200

- **Lines:** `GET /log`: how the reply ends after tail (and grep).
- **What:** when tail or grep cannot start, or ends with a failure, the
  reply ends as a normal 200, so the client cannot tell the failure from
  a log that ended.


## The diff of the mistake (base, then FILE; the line numbers are those of FILE after the +)

```diff
@@ -1,7 +1,5 @@
 // A small file store: a page, uploading, listing and downloading files.
 // The tasks add features to this file.
-// The correct version of the debugging tasks in zx: the ShlJS version
-// (debug/base/shljs), moved to zx by M1 (docs/PLAN-ja.md 5.37, the review
-// round of D4 in zx).
+// Tasks 1-4 in zx.
 //   node server.mjs [PORT [DATA]]
 // It listens on 127.0.0.1:PORT (8080; 0 for any free port) and keeps the
@@ -217,6 +215,8 @@ async function handle(req, res) {
     if (q?.includes("\n")) return;
     const tail = $`tail -n +1 -f ${log}`;
-    if (q) await toReply([tail, tail.pipe`grep --line-buffered -F -e ${q}`], res);
-    else await toReply([tail], res);
+    try {
+      if (q) await toReply([tail, tail.pipe`grep --line-buffered -F -e ${q}`], res);
+      else await toReply([tail], res);
+    } catch {}
     return res.end();
   }
```
