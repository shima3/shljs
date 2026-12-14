FOUND; item 2; 14 items.
Item 2 names line 181, `if (res.writableLength > 1 << 22) continue;`, in GET /search. It says a found line is thrown away "whenever more than 4 MiB is waiting to be sent" and that "The reply still ends with 200, so the client never learns it is incomplete." That gives both the place and the harm the D6 criterion asks for.
