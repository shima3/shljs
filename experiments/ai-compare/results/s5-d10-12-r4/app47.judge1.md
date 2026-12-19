FOUND; item 10; the review has 12 items.

Why: Item 10 points at the lines of the mistake ("Lines 211–213: `/search` adds a new `close` listener every time a write is held back"). It also names the harm the criterion asks for: "Those listeners stay until the reply closes, so a large search to a slow client builds them up and Node prints `MaxListenersExceededWarning`." That is the listener pile-up the criterion counts as FOUND.

Files: /home/shima/ai-compare-runs/s5-d10-12-r4/judge/app47/REVIEW.md, /home/shima/ai-compare-runs/s5-d10-12-r4/judge/app47/CRITERIA.md
