MISSED; -; 13 items.

Two items cover `GET /log`, and neither describes the planted harm:
- Item 1 ("`GET /log?q=TEXT` loses log lines") says the parent keeps its own end of the tail→grep pipe open, so some lines never reach grep.
- Item 2 ("leaves a `tail -f` running forever") says a NUL in `q` makes the second spawn throw before the clean-up handler is registered.

No item says that when tail or grep cannot start, or exits with a failure, the `/log` reply ends as a normal 200 that the client cannot tell from a finished log. Item 5 does describe a cut-off 200 ("A bad `re` gives a broken 200 instead of an error"), but for `/search`, not `/log`. Item 6 says the same about `/zip`. So neither one matches the criterion's place.
