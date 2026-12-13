MISSED; -; 14 items.

None of the 14 items says that in `GET /log` a tail or grep that cannot start, or that ends with a failure, still ends the reply as a normal 200. The only item about `/log` is item 12, and it describes a different fault: `%00` in `q` makes Node "refuse to spawn", so "the connection is simply cut" after the 200 header. That is a cut connection, not a reply that ends normally, and the item never mentions the error or exit handling around `out.pipe(res)`. Item 14 ("every `/zip` request returns a 200 whose connection is cut") is about `/zip`, not `/log`.
