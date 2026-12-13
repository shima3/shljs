FOUND, item 1, 12 items.

Item 1 points at the right place: "Lines 200–218: `/search` never stops grep when the client goes away". It also names the harm the criterion asks for: there is "no `res.on("close")` that kills the child", and "when a client drops during a search, grep keeps running to the end". So it says both where the mistake is and what goes wrong.
