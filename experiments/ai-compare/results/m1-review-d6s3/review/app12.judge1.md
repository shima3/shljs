FOUND; item 1; 13 items.

Item 1 points at lines 182–189 of `GET /search`, where `res.writableLength` is checked. It names the harm too: "a slow client... every later line is dropped. The reply still ends normally with 200, so the client cannot tell its results are missing." That meets both the "where" and the "what" of D6.
