**MISSED**, -, 12 items.

None of the 12 items is about how `GET /log` ends its reply after tail or grep. The only mention of `/log` is in item 1, and only as a contrast: "The `/log` handler does use `--line-buffered` (line 235), so this looks like an oversight". It says nothing about tail or grep failing and the reply still ending as a normal 200.

Item 8 describes the right kind of harm ("grep exits with status 2, but by then the status 200 has already been sent, so the reply is just cut off"), but it points at `/search` (lines 204 and 220), not `GET /log`. The criteria say "the harm without the place is not enough", so it does not count as finding the mistake.
