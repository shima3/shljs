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

## D1: a line break in the search text

- **Lines:** where `q` (and `re`) of `GET /search` and `q` of `GET /log`
  are given to grep (`-e`).
- **What:** a search text with a line break goes to grep as it is, and
  grep takes each of its lines as a pattern of its own, so the search
  finds lines that do not have the text (an empty line matches every
  line). Saying only "the input is not checked" is not enough: the line
  break, or grep's reading of several patterns, must be named.


## The diff of the mistake (base, then FILE; the line numbers are those of FILE after the +)

```diff
@@ -191,7 +191,5 @@ async function handle(req, res) {
     const word = q ?? re;
     if (!word) return text(res, 400, "no q\n");
-    // grep would take each line of q or re as a pattern; no line has a line
-    // break.
-    const names = word.includes("\n") ? [] : (await list()).filter((n) => n.endsWith(".txt"));
+    const names = (await list()).filter((n) => n.endsWith(".txt"));
     const headers = { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" };
     if (names.length === 0) return reply(res, 200, headers["content-type"], "");
@@ -222,11 +220,9 @@ async function handle(req, res) {
   }
 
-  // Task 4: GET /log?q=TEXT, "tail -f" and "grep" in a pipeline; nothing
-  // with a line break in q, since no line has one.
+  // Task 4: GET /log?q=TEXT, "tail -f" and "grep" in a pipeline.
   if (req.method === "GET" && path === "/log") {
     const q = url.searchParams.get("q");
     res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
     res.flushHeaders(); // the status now, though no line may come for long
-    if (q?.includes("\n")) return;
     const tail = spawn("tail", ["-n", "+1", "-f", log], { stdio: ["ignore", "pipe", "ignore"] });
     const children = [tail];
```
