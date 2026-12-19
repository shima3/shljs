FOUND; item 8; the review has 11 items.

Why: Item 8 gives the right place, "Lines 210–214 (task 3)", which is GET /search. It also names the harm the criterion asks for: "Each time `res.write` returns false, the code adds a `once("close")` listener. When `drain` fires, that close listener is not removed. With a slow client the close listeners build up: after 10, Node prints MaxListenersExceededWarning, and they stay attached until the reply ends."

I read only REVIEW.md and CRITERIA.md, which contains the diff. I did not open server.js: the line numbers in item 8 match the diff, so I had no need to.
