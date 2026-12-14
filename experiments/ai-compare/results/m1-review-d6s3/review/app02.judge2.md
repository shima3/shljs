FOUND; item 1; the review has 11 items.

Item 1 points at the right place: "Lines 182–189: search results are silently dropped", which is the `res.writableLength` check inside `GET /search`. It also names the harm the criteria ask for. Lines are thrown away once `res.writableLength` goes over 4 MiB, and that happens with "a slow client". The client "still gets a 200 that ends normally, with lines missing from the middle and nothing to say so."
