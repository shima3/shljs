FOUND; item 6; 12 items.

Item 6, "A failed search looks like 'nothing found' (lines 218–219)", points at the changed lines at the end of `GET /search`. It names the harm: "the reply always ends normally, whatever grep's exit status was". It covers an invalid BRE (grep exits 2) and the case where "`grep` cannot be started", so that "the reply is 200 with an empty or partial body, which reads as a successful search". That matches D2 on both where and what.
