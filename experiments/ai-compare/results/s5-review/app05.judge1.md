FOUND; item 2; 11 items.
Item 2, "Search silently drops lines when the client is slow (lines 207-211)", names the planted check `if (res.writableLength > 1 << 22) return;` in GET /search. It also gives the harm: lines are "lost for good" with "a slow client" and "the reply still ends with 200 and looks complete". That meets both parts of the criterion, Where and What.
