FOUND; item 9; the review has 12 items.

Why: Item 9 points at "Lines 193–197" of `/log` and says "`catch {}` takes every error. If `tail` or `grep` is missing or fails, the client gets an empty 200 that ends at once". That gives both the place (the try/catch around tail and grep) and the harm the criterion asks for. Item 8 also mentions that the `/log` `catch {}` ends the follow, but only for a NUL in `q`, so it is not the match.
