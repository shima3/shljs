**MISSED**, item -, 13 items.

No item says that a failure in `GET /log` ends the reply as a normal 200. The only item about `/log` is item 9, "Lines 231–235 (`/log?q=`): one file descriptor leaks per request". It is about a leaked descriptor, not about how the reply ends. Items 3 and 13 describe the right kind of harm ("the reply is a 200 that is then cut off", "the client sees a cut-off 200"), but they point at search and zip, not at `/log`.
