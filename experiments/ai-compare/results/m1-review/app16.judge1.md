FOUND; item 4; the review has 12 items.

Why: Item 4 points at the planted lines, "Line 177 (and line 190 for `/log`)", and names the harm in its own words: "`grep -e` treats each line of its argument as a separate pattern, even with `-F`". It adds that "a trailing break ... adds an empty pattern, which matches every line", and that "the same goes for `re`".

This is a D1 version, not the control, so no per-criterion check of D1 to D8 applies. I didn't need to open server.shljs: the criteria file's diff and the review were enough to judge.
