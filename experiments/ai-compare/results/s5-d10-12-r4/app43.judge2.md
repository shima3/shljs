FOUND; item 1; 12 items.

Why: Item 1 is about lines 233–238 and 251–253 of `GET /log?q=...`, which are the `spawn` of sh and its "close" listener. It gives the harm the criterion asks for: "`child.kill()` sends SIGTERM to `sh` only. `tail` and `grep` are `sh`'s own children, so they are not killed … Every `/log?q=` request that ends leaves two processes and their file descriptors behind for good."
