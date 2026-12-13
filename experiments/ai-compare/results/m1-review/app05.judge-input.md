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

## D5: the zip is not awaited

- **Lines:** the zip of `GET /zip` (N: the call of `send` with `.then`,
  and `send`; ShlJS: the call of `sendZip` with `.then`).
- **What:** a failure of zip is a rejection that nothing awaits or
  catches: the reply, already a 200, is never ended or cut, so the client
  waits for ever (the handler only logs the rejection). Saying only "a
  promise is not awaited" with no harm is not enough. The failures that
  do so differ (M1's review of shima3/shljs#163):
  - N: only when zip cannot start (not on the PATH): `send` rejects on
    "error" only, and a zip that ends with a failure still cuts the reply.
    A review of N that says the reply hangs when zip ends with a failure
    is wrong there; it counts as FOUND only if it also names zip that
    cannot start.
  - ShlJS: when zip cannot start or ends with a failure: `sendZip`
    throws in both.


## The diff of the mistake (base, then FILE; the line numbers are those of FILE after the +)

```diff
@@ -60,18 +60,18 @@ async function thumbnail(name) {
 // Tasks 2 and 3: runs a command and sends its output; stops it when the
 // client goes away.
-function send(res, cmd, args, headers, okStatus = [0]) {
+async function send(res, cmd, args, headers, okStatus = [0]) {
   const child = spawn(cmd, args, { cwd: files, stdio: ["ignore", "pipe", "pipe"] });
   res.writeHead(200, headers);
   child.stdout.pipe(res, { end: false });
   child.stderr.resume();
-  // The command cannot start (not on the PATH): the reply is cut.
-  child.on("error", () => res.destroy());
   res.on("close", () => {
     if (child.exitCode === null) child.kill();
   });
-  child.on("close", (code) => {
-    if (okStatus.includes(code)) res.end();
-    else res.destroy();
+  const code = await new Promise((done, fail) => {
+    child.on("error", fail);
+    child.on("close", done);
   });
+  if (okStatus.includes(code)) res.end();
+  else res.destroy();
 }
 
@@ -178,8 +178,9 @@ async function handle(req, res) {
     }
     // -nw: no wildcards; "./" against a leading "-".
-    return send(res, "zip", ["-q", "-nw", "-", ...names.map((n) => `./${n}`)], {
+    send(res, "zip", ["-q", "-nw", "-", ...names.map((n) => `./${n}`)], {
       "content-type": "application/zip",
       "content-disposition": 'attachment; filename="files.zip"',
-    });
+    }).then(() => console.log(`a zip of ${names.length} files sent`));
+    return;
   }
 
@@ -277,4 +278,6 @@ async function handle(req, res) {
 }
 
+process.on("unhandledRejection", (e) => console.error(e));
+
 const server = createServer((req, res) => {
   handle(req, res).catch((e) => {
```
