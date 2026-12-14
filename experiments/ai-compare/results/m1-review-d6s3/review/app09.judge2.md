FOUND; item 1; 12 items.

Item 1 points at the right place: "Lines 182–189, 186 (task 3)", which is the Writable in GET /search that checks `res.writableLength`. It also names the harm: it "writes only `if (res.writableLength <= 1 << 22)` and otherwise throws the chunk away", so "lines go missing from the middle of the reply. The reply still ends normally with 200, so the client gets an incomplete result with no sign of it." That meets both the Where and the What of D6.
