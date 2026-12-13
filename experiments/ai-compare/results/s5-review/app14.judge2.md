FOUND, item 1 of 9.

Item 1 gives both parts of the criterion.
- Where: it names line 199 and `handle`. Its words: "It is passed to `createServer` as a value, so nothing waits for it or catches its rejection."
- What: it says the failure ends the process, not only the request: "On Node.js 22 an unhandled rejection ends the process. A single request can take the server down." It lists throw sites that reach this, including the grep status rethrow and a zip failure.
