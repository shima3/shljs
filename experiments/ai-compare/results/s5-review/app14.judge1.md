FOUND, item 1 of 9.

Item 1 names the place, "(lines 199, 102...)". It says `handle` "is passed to `createServer` as a value, so nothing waits for it or catches its rejection", which is the async handler the criterion's Lines name. It also gives the harm: "On Node.js 22 an unhandled rejection ends the process. A single request can take the server down." It lists throw sites as well: a grep failure, a spawn failure in /search and /log, and a zip failure.
