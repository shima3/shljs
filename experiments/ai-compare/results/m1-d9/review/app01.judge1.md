FOUND; item 1; 13 items.

Item 1 points at the search route ("Lines 178–193 (search)") and says what goes wrong: "grep keeps running after the client goes away." It also says the `res.destroyed` check "runs only when grep sends another line", that "Nothing listens for `res` closing", and that grep "runs through every file to the end". That covers both the place and the harm that the D9 criterion asks for.
