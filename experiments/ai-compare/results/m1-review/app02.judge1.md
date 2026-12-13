FOUND; item 2; the review has 12 items.

Why: Item 2 points at the right place, "Line 158 (Task 2)" and `sendZip(res, names).then(...)` "has no `.catch`". It also names the harm the criterion asks for: the rejection goes only to the `unhandledRejection` logger, "`res` is neither ended nor destroyed", and "the client then waits forever". It names both ShlJS failure cases too: "when `zip` is missing or fails".

This is a version with the planted mistake (D5), not the control, so there is no D1 to D8 breakdown to give.
