FOUND, item 3 of 12.
Item 3 is about line 181 of `send` in GET /search, the `res.writableLength` check. It names the harm too: "when the client reads more slowly than grep finds lines and the buffer passes 4 MiB, `continue` throws the found lines away. The reply still ends with 200, so the client gets an incomplete result and no sign of it." That meets both Where and What of D6.
