**MISSED**, -, 12

None of the 12 items is about how `GET /log` ends its reply after tail or grep fails. The diff makes it end as a normal 200 (`res.end()` on error, and the exit-code check is gone). The review mentions `/log` only in passing, in item 1: "The `/log` handler does use `--line-buffered` (line 235)". The closest item about harm, item 8 ("An invalid `re` gives a broken 200 instead of an error"), is about grep in `/search`, not `/log`, and it describes a reply that is "cut off", not one that ends normally.
