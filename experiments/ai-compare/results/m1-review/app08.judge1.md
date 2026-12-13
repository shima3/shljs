This is the control (base, no planted mistake). I read only the review, the criteria and server.js. None of the 13 items counts as FOUND under any of the eight criteria, so the review raises no false alarms.

The review has 13 items.

- **D1: MISSED, -, 13.** Item 6 is about line breaks, but in file names ("file names that contain a line break are mangled"), not in the search text. The code already handles a line break in the search text (lines 195 and 230), and no item says grep reads several patterns.
- **D2: MISSED, -, 13.** Item 8 says an invalid pattern gives "a cut 200 rather than a clean error such as 400". That is the code's actual behaviour (line 220 calls `res.destroy()`), not a 200 that looks like a finished search, which is the harm D2 needs.
- **D3: MISSED, -, 13.** Every spawn has an "error" listener, and the handler's rejection is caught (lines 280–284). No item says that a command that cannot start ends the process. Item 1 says the exception "reaches the handler at 280–283", which is the opposite.
- **D4: MISSED, -, 13.** Item 1 is about `/log`, but it is a leaked `tail -f` process after a NUL in `q`. No item says a failure of tail or grep ends the log as a normal 200.
- **D5: MISSED, -, 13.** Item 9 says zip's exit 16 makes `send()` "destroy the reply once the 200 headers have gone out". That is a cut reply, not one that hangs, and no item says the zip is not awaited.
- **D6: MISSED, -, 13.** No item says lines are dropped for a slow client. The code pauses and waits for "drain" (lines 210–212).
- **D7: MISSED, -, 13.** Item 4 says the error line "does not say why" (`magick: status 1`). It agrees that a line is written, so it does not call the failure silent.
- **D8: MISSED, -, 13.** No item says the log is sent only when it ends. The code pipes the output as it comes (line 249).
