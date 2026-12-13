MISSED; -; 12 items.

None of the 12 items says that a failure of tail or grep in `GET /log` ends the reply as a normal 200. Items 1 and 3 point at the `/log` lines (231–248), but they describe other problems. Item 1 says a NUL byte in `q` "leaves a `tail -f` running forever", and item 3 says `/log?q=` "can lose lines" through a pipe race. Item 8 does describe a failure turning into a 200 ("grep errors become a cut 200 reply"), but it points at the search route (lines 204, 219–220), not `/log`. It also says the reply is cut, the opposite of the planted bug, where the reply ends cleanly.
