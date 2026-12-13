FOUND; item 1; 13 items.

Item 1 points at the search code ("Lines 178–193 (search)") and names the harm the criterion requires: "grep keeps running after the client goes away". It also says the only check is `if (res.destroyed) break`, which "runs only when grep sends another line", that "Nothing listens for `res` closing", and that "grep runs through every file to the end". That is the criterion's what (the ShlJS loop looks at the client only when a line comes) at the criterion's where.
