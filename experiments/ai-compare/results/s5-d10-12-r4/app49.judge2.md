FOUND, item 1, 13 items.

Item 1 is titled "`/log?q=` leaves `tail` and `grep` running after the client goes away (lines 233–238, 251–253)". That points at the sh spawn and the listener of the response's "close". The item says what goes wrong in the criterion's terms: "`child.kill()` sends SIGTERM to `sh` only… So `tail -f` and `grep` become orphans and keep running… If `q` never matches, both run forever… every `/log?q=` request leaves processes and descriptors behind."
