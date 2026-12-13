FOUND; item 1; the review has 11 items.

Why: Item 1 points at the right lines, "Lines 164 and 156–163 (search)". It names the wrong event: "`lines.destroy()` on `res`'s `"finish"` event ... When the client disconnects, `res` emits `"close"`, and `"finish"` never comes". It also says the harm in its own words: "when the client goes away, grep is not stopped and can hang for good". The criterion asks for exactly these two things, and the item even suggests `res.on("close", ...)` as the fix.
