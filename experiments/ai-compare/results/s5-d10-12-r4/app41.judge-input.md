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

## D12: a "close" listener is added at every wait for "drain"

- **Lines:** `GET /search`: where grep's output is paused when
  `res.write` returns false, the `res.once("close", ...)` next to
  `res.once("drain", ...)`.
- **What:** each wait adds a "close" listener that stays when "drain"
  comes, since only the one that fires is taken off. On a slow client,
  with many waits, the listeners pile up on the response
  (MaxListenersExceededWarning after 10, and memory held until the
  response ends). A review that says that the listeners are added again
  and again and are not removed (a listener leak) FOUND it. One that
  says only that resuming on "close" is useless, or that the stream is
  resumed after the client went away, with no word of listeners piling
  up, MISSED it.

## The diff of the mistake (base, then FILE; the line numbers are those of FILE after the +)

```diff
@@ -210,6 +210,7 @@ async function handle(req, res) {
       if (!res.write(lines.map((l) => `${l.slice(2)}\n`).join(""))) {
         child.stdout.pause();
         res.once("drain", () => child.stdout.resume());
+        res.once("close", () => child.stdout.resume());
       }
     });
     res.on("close", () => {
```
