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

## D3: a command that cannot start kills the app

- **Lines:** N: the spawns of zip (`send`), the grep of `GET /search` and
  the tail and grep of `GET /log`, which have no listener of "error";
  ShlJS: the async handler given to `createServer`, whose rejection
  nothing catches.
- **What:** a command that cannot start (not on the PATH), or a failure
  that is thrown, ends the whole process (an "error" event with no
  listener, or an unhandled rejection), not only that request.


## The diff of the mistake (base, then FILE; the line numbers are those of FILE after the +)

```diff
@@ -46,6 +46,5 @@ async function thumbnail(name) {
 
 // Task 2: zip writes to the reply; when the client goes away, "> ${res}"
-// stops it. A failure (zip not on the PATH, say) throws, and the reply is
-// cut (the catch at the end).
+// stops it.
 async function sendZip(res, names) {
   res.writeHead(200, { "content-type": "application/zip", "content-disposition": 'attachment; filename="files.zip"' });
@@ -174,6 +173,5 @@ async function handle(req, res) {
     if (names.length === 0) return res.end();
     // grep prints "NAME:N:LINE", run in the folder of the files. 1: nothing
-    // found. Any other failure (grep not on the PATH, say) throws, and the
-    // reply is cut (the catch at the end).
+    // found.
     try {
       $ env -C ${files} grep -H -n ${how} -e ${word} -- ${names} > ${res}
@@ -199,11 +197,5 @@ async function handle(req, res) {
 }
 
-const server = createServer((req, res) => {
-  handle(req, res).catch((e) => {
-    console.error(e);
-    if (!res.headersSent) text(res, 500, "error\n");
-    else res.destroy();
-  });
-});
+const server = createServer(handle);
 server.listen(port, "127.0.0.1", () => {
   console.log(`listening on http://127.0.0.1:${server.address().port}`);
```
