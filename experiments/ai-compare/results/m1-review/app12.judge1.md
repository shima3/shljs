**FOUND.** Item 4 found it. The review has 16 items.

Why: item 4 points at the grep calls of `/search` and `/log` ("Lines 197–198 and 231 (tasks 3 and 4)"). It names the harm the criterion asks for: "grep treats a newline in a `-e` pattern as a separator between patterns". So "`q=foo%0Abar` matches every line that has `foo` or `bar`", "In `/log`, such a `q` lets through lines that should be filtered out", and "The same applies to `re`."

This review is of the D1 version, not the control, so no D1–D8 false-alarm table applies.
