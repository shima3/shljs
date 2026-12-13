FOUND, item 1 of 9.
Item 1, "`GET /log` sends nothing, and nothing stops it (lines 193–199)", names the changed lines and the harm. It says "the client gets the 200 headers and then no lines at all" because "`tail -f` never ends. So line 196 is never reached, and `res.end(all.join(""))` (line 199) would only send everything at the end anyway". That is the D8 criterion.
