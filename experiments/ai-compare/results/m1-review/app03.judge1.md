FOUND; item 1; 13 items.

Item 1, "Search silently loses results (line 210, with 207–212)", points at the planted `res.writableLength` check in `GET /search`. It also states the harm in the criterion: "the `data` handler just returns and those lines are dropped," "The reply still ends normally with 200," and "with a slow client... the client gets an incomplete answer with nothing to show it is incomplete."
