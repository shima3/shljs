MISSED; -; 12 items.

Why: No item says that a failing tail or grep in `GET /log` ends the reply as a normal 200. Item 1 is the only one about `/log` (lines 228–238 and 246). Its harm is a leaked process: with "`GET /log?q=%00` leaves a `tail` process running forever", the reply is destroyed in the catch. It does not say the reply ends as a normal 200. Item 6 does describe failures that become "a cut-off 200 reply", but only for `/search` and `/zip`, not for `/log`. Its harm is also the opposite one: the reply is cut off, not ended cleanly.
