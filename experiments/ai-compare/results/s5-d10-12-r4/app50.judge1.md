FOUND; item 1; the review has 12 items.

Why: Item 1 points at the right place, "Lines 233–239 and 251–253: `GET /log?q=TEXT`", which are the sh spawn and the "close" listener. It also says what goes wrong: "`child.kill()` sends SIGTERM only to `sh`. The `tail -f` and `grep` that `sh` started are not signalled and are left without a parent ... Every follower that disconnects leaks two processes." That is the D10 criterion: killing the shell does not stop tail and grep, so they are left running after the client goes away.
