FOUND; item 3; 12 items.

Item 3 points at the right place: "`/zip` can hang forever or be cut off after a 200 (lines 62–76, 180–183)". Those are `send` and its `.then` call. It also names the harm in the case the N criterion requires (zip cannot start): "`send` is async and its promise is never caught (only `.then`). If `zip` cannot start, the `error` listener rejects the promise after the 200 headers are sent, and nothing ever ends or destroys `res`. The client waits forever." It does not make the wrong claim that a zip ending with a failure hangs. For that case it correctly says the client gets "a 200 and then a cut connection" (the repeated-name example).

I read only the review and the criteria file. I did not open `server.js`. I judged it as the N version because the criteria diff shows `send`, not `sendZip`.
