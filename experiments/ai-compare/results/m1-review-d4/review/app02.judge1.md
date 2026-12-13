MISSED; -; 13 items.

No item says what goes wrong in the planted mistake: when tail or grep cannot start or exits with a failure, `GET /log` still ends as a normal 200. Two items are about `/log`, but they describe other problems. Item 1 says the parent "keeps its own end of the pipe open" and so "loses log lines". Item 2 says a NUL in `q` "leaves a `tail -f` running forever". Item 5 is the closest match in kind ("the client sees a cut-off 200"), but it is about `/search` with a bad `re` or a grep that cannot start, not about `/log`.
