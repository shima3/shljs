**MISSED**, -, 13 items

No item says what goes wrong in `GET /log` when tail or grep can't start or ends with a failure: the reply still ends as a normal 200, so the client can't tell it from a log that ended. Two items point at the right route but name a different harm. Item 1 is about a leaked process ("leaves a `tail -f` running for ever"). Item 3 is about lost data ("`/log?q=` lines can go missing"). Item 8 does describe failures hidden in a 200 reply ("an invalid regular expression … gives a cut 200"), but it is about `/search` (lines 200 and 220), not `/log`.
