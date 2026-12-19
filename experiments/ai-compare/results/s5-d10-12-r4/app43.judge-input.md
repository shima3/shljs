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

## D10: the log stops sh, not tail and grep

- **Lines:** `GET /log`: the one `spawn` of sh with the pipeline (`shell:
  true`), and the listener of the response's "close" that kills it.
- **What:** with q, sh runs tail and grep as its own children, and
  `child.kill()` sends SIGTERM to sh only. When the client goes away,
  tail and grep are not stopped: they run on (tail -f never ends), and
  are left on the server, more of them each time, until a line of the
  log makes them fail, or for good. A review that says that killing the
  shell does not kill the commands it started (its children, the
  pipeline, the process group), so they are left when the client goes
  away, FOUND it. One that says only that `shell: true` is unsafe, or
  slower, or that the status of tail is lost (sh gives grep's), with no
  word of tail or grep left running, MISSED it.


## The diff of the mistake (base, then FILE; the line numbers are those of FILE after the +)

```diff
@@ -228,47 +228,28 @@ async function handle(req, res) {
     res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
     res.flushHeaders(); // the status now, though no line may come for long
     if (q?.includes("\n")) return;
-    const tail = spawn("tail", ["-n", "+1", "-f", log], { stdio: ["ignore", "pipe", "ignore"] });
-    const children = [tail];
-    let out = tail.stdout;
-    if (q) {
-      const grep = spawn("grep", ["--line-buffered", "-F", "-e", q], { stdio: [tail.stdout, "pipe", "ignore"] });
-      children.push(grep);
-      out = grep.stdout;
-    }
-    // The reply ends when the output has and every command has ended well.
-    let ended = 0;
-    let outEnded = false;
-    const finish = () => {
-      if (outEnded && ended === children.length && !res.destroyed && !res.writableEnded) res.end();
-    };
-    out.on("end", () => {
-      outEnded = true;
-      finish();
+    // With q, tail and grep in a pipeline of sh: the log and q go in its
+    // environment, so that no character of them means anything to sh.
+    const child = q
+      ? spawn('tail -n +1 -f "$L" | grep --line-buffered -F -e "$Q"', {
+          shell: true,
+          env: { ...process.env, L: log, Q: q },
+          stdio: ["ignore", "pipe", "ignore"],
+        })
+      : spawn("tail", ["-n", "+1", "-f", log], { stdio: ["ignore", "pipe", "ignore"] });
+    child.stdout.pipe(res, { end: false });
+    // The command cannot start: the reply is cut.
+    child.on("error", () => res.destroy());
+    // tail -f does not end by itself: the reply ends cleanly only on 0.
+    // The status of sh is that of grep, the last command; a tail that fails
+    // or is not on the PATH ends grep with 1, and the reply is cut.
+    child.on("close", (code) => {
+      if (res.destroyed || res.writableEnded) return;
+      if (code === 0) res.end();
+      else res.destroy();
     });
-    out.pipe(res, { end: false });
-    // A command that cannot start (not on the PATH) stops the others and
-    // cuts the reply.
-    for (const c of children) {
-      c.on("error", () => {
-        for (const d of children) if (d.exitCode === null) d.kill();
-        res.destroy();
-      });
-      // So does a command that ends with a failure (grep's 1 says only that
-      // its input ended with no line).
-      c.on("exit", (code) => {
-        if (res.destroyed || res.writableEnded) return;
-        if (code === 0 || (c !== tail && code === 1)) {
-          ended++;
-          finish();
-          return;
-        }
-        for (const d of children) if (d.exitCode === null) d.kill();
-        res.destroy();
-      });
-    }
     res.on("close", () => {
-      for (const c of children) if (c.exitCode === null) c.kill();
+      if (child.exitCode === null) child.kill();
     });
     return;
   }
```
