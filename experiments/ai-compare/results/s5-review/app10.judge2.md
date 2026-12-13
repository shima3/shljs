FOUND; item 1; the review has 12 items.
Why: item 1 points at "`GET /log` ... (lines 245-251)" (the changed lines) and names the harm: output "goes into `chunks` and is written only on the stream's `"end"`. `tail -f` never ends ... A client gets the 200 headers ... and then nothing, forever". That covers both the Where and the What of the D8 criterion.
