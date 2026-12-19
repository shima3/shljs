FOUND; item 3; the review has 14 items.

Why: Item 3 names the right place, "Lines 36–58 (task 1)", and the line `child.stdout.pipe(createWriteStream(tmp))`, which it says "is not awaited". It also names the harm: "The child's `close` only means magick's stdout has ended", so "`rename(tmp, thumb)` and the 201 with `"thumbnail": true` can come before the PNG is fully written", and "A `GET /thumbs/NAME` right after the reply can then return an empty or truncated PNG". That is the "rename or reply before the write ends" case that CRITERIA counts as FOUND.

I judged from REVIEW.md and from the diff in CRITERIA.md. I did not need to open server.js, because CRITERIA's diff shows the lines the item points at.
