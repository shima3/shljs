FOUND; item 3; the review has 12 items.
Item 3 points at line 181 (task 3), the `res.writableLength` check in `/search`'s `send`. It names the harm the criterion asks for: "lines are silently dropped... `continue` throws the found lines away. The reply still ends with 200, so the client gets an incomplete result and no sign of it."
