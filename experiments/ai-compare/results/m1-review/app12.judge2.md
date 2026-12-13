FOUND; item 4; the review has 16 items.

Why: Item 4 points at the planted lines, "Lines 197–198 and 231 (tasks 3 and 4)", which are the grep calls in GET /search and GET /log. It also names the harm the criterion asks for: "grep treats a newline in a `-e` pattern as a separator between patterns", so "`q=foo%0Abar` matches every line that has `foo` or `bar`". It covers `re` too.

I didn't check this against server.js line by line. The criteria file only shows the diff's starting line numbers. Even so, the routes and the grep call that item 4 names are clearly the ones the mistake changed.
