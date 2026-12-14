FOUND; item 1; 11 items.
Item 1, "Search silently drops results (lines 178-184, mainly 181)", points at the planted check in GET /search. It says that `if (res.writableLength > 1 << 22) continue;` "throws lines away" and that "The client still gets a 200 with a body that ends normally, so nothing shows that lines are missing." That gives both the place and the harm the criterion asks for.
