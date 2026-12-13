MISSED; -; 14 items.

No item says that a failure of tail or grep in `GET /log` ends the reply as a normal 200. Item 2 is the only item about `/log` (lines 231–235). It describes a different harm: a NUL in `q` makes the grep spawn throw, "so `tail -f log.txt` is never killed". It even says the error handler "only destroys the reply", so it does not report a clean 200 end that the client cannot tell from a finished log. Items 6, 8 and 12 describe a 200 that fails or is cut off, but they are about `/search` and `/zip`, not `/log`.
