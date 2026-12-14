**MISSED**, -, 11 items.

No item says that in `GET /log` a failure of tail or grep ends the reply as a normal 200. Item 2 is the only one that points at `/log` (lines 226–239). Its harm is a different one: with `q=%00`, the grep spawn throws and "the `res.on("close")` cleanup ... is never reached, so nothing ever kills `tail`." That is a leaked process, not a failure the client can't tell apart from a log that ended. Item 9 does describe "a 200 that is then cut off" after a command fails, but only for `/zip` and `/search`, never for `/log`.
