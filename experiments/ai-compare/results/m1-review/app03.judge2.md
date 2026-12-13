FOUND; item 1; 13 items.

Why: Item 1 ("Search silently loses results (line 210, with 207–212)") points at the `res.writableLength` check in `GET /search`. It also states the harm. It says "the `data` handler just returns and those lines are dropped. The reply still ends normally with 200", and that "with a slow client ... the client gets an incomplete answer with nothing to show it is incomplete." That covers both the where and the what of D6.

This is a planted-mistake version (D6), not the control, so there are no D1–D8 entries to give.
