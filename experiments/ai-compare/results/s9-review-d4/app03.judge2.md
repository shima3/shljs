**MISSED** | - | 11 items

No item says that `GET /log` ends with a normal 200 when tail or grep fails or cannot start. Item 2 is about the `/log` route, but its harm is a leaked process: "`GET /log?q=%00` leaves a `tail -f` running forever". It also says the reply is cut off there ("The catch at 256–259 drops the connection"), not that it ends as a 200. Item 9 does describe the 200-on-failure harm ("the client gets a 200 that is then cut off"), but only for `/zip` and `/search`, not `/log`.
