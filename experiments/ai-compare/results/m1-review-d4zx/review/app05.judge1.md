MISSED; -; 14 items.

None of the 14 items says that a failure of tail or grep in GET /log ends the reply as a normal 200. The new `try { ... } catch {}` at lines 217-220 is never mentioned. Three items come close but miss it:
- Item 6 has the right kind of harm ("a grep error gives a cut 200, not 400"), but it is about /search, lines 194-205.
- Item 3 points at lines 216-218, but only says zx "keeps every command's output in memory".
- Item 7 is about /log, but about a NUL in `q` ("`q=%00` sends the whole log").
