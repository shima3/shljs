FOUND, item 1, 13 items.

Item 1 is "Lines 182-189, 186: search output is silently lost". That is the `lines` Writable in `GET /search`, with its `res.writableLength` check. It gives both parts of the criterion.
- Where and how lines are lost: it "simply drops a chunk when `res.writableLength` is over 4 MiB".
- What the client sees: "A slow client... gets a 200 reply that is missing lines in the middle, with nothing to show they are missing."

I read only the review and the criteria file. I did not need server.shljs, because the diff in the criteria already shows the planted lines.
