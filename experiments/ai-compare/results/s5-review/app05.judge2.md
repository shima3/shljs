FOUND; item 2; the review has 11 items.
Why: Item 2 points at the changed lines ("lines 207-211", `if (res.writableLength > 1 << 22) return;`) in GET /search. It also names the harm in the criterion: it "throws away the lines of that chunk... lost for good. The reply still ends with 200 and looks complete... with a slow client".
