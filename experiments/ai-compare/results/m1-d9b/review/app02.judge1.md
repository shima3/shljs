FOUND, item 1 of 13.

Item 1 names the place: "`/search` does not stop `grep` when the client goes away (line 216)". It also names the harm the criterion asks for: when the reply closes, the code "only destroys `child.stdout` and never kills `grep`", and grep "only dies from SIGPIPE when it next writes a match". So if grep "matches nothing at all, it runs to the end of the search."
