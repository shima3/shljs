FOUND; item 1; the review has 13 items.

Item 1 names the right place: "Lines 182-189 (search)", which is the Writable that checks `res.writableLength`. It also names the harm: lines are thrown away beyond 4 MiB, and "When a client reads slowly ... the reply is missing lines but still ends normally with a 200, so the client cannot tell." That meets both parts of the D6 criterion.
