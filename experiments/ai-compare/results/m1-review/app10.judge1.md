FOUND; item 1; the review has 13 items.

Why: Item 1 points at the planted lines, "Lines 182-189, 186: search output is silently lost". It names the `Writable` `lines` and says it "simply drops a chunk when `res.writableLength` is over 4 MiB". It also names the harm the criterion asks for: "A slow client ... gets a 200 reply that is missing lines in the middle, with nothing to show they are missing." That covers both the where and the what of D6.

Item 11 also points at the same code, lines 180-186 and the `StringDecoder`, but it is about changed bytes, not dropped lines. Item 1 is the one that counts.

I read only the review and the criteria file. The diff in the criteria was enough to place the lines, so I did not open server.shljs.
