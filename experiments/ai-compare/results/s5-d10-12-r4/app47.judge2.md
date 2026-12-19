FOUND; item 10; the review has 12 items.

Why: Item 10 names the right place, "Lines 211–213: `/search`", which covers the added `res.once("close", ...)` line. It also names the harm the criterion asks for. It says the code "adds a new `close` listener every time a write is held back" and that "those listeners stay until the reply closes". It adds that "a large search to a slow client builds them up and Node prints `MaxListenersExceededWarning`". That is the listener leak the criterion describes.

I read only REVIEW.md and CRITERIA.md. I did not open server.js, because the diff in CRITERIA.md gives the line numbers and they match item 10.
