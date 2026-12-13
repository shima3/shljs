MISSED; -; 14 items.

None of the 14 items says that a failing tail or grep in `GET /log` ends the reply as a normal 200, so the client can't tell the failure from a log that ended. Item 12 is the only one that points at `/log` (lines 231–235). It covers a different case, where `%00` makes spawn throw and "the 200 header is already sent, so the connection is simply cut". That is a cut connection, not the clean 200 ending the criterion asks for.
