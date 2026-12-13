FOUND; item 1; the review has 12 items.
Item 1 names the place, "`GET /log` never sends a line (lines 245-251)". It also names the harm: the output "goes into `chunks` and is written only on the stream's `"end"`. `tail -f` never ends", so "a client gets the 200 headers ... and then nothing, forever". That matches both the Where and the What of D8.
