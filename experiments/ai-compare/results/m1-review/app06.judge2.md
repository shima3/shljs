FOUND. Item 2 of 12.

Why: Item 2 names the right place, "the `zip`, `grep` or `tail` children" spawned at lines 63, 198, 228 and 232 (`send`, `GET /search`, `GET /log`). It also names the harm: they have no `error` listener, so "a failed spawn emits an unhandled `error` and the Node process exits", which "takes down every client". One of the triggers it lists is the criterion's own case, "`zip` or `grep` missing from the server".

This is not the control run, so I did not judge D1 to D8.
