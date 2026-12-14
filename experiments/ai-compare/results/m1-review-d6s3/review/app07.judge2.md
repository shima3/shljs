FOUND; item 1; the review has 11 items.

Item 1 names the right place, "Search silently drops results (lines 178-184, mainly 181)", and quotes the check `if (res.writableLength > 1 << 22) continue;`. It also states the harm: lines are thrown away and "The client still gets a 200 with a body that ends normally, so nothing shows that lines are missing." That meets both the "where" and the "what" of the D6 criterion.
