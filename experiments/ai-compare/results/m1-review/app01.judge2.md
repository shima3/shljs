FOUND, item 1 of 13.

Why: Item 1 points to the right place, "`GET /log` ... (lines 245–251)", where the output is collected in `chunks`. It also names the harm: the output "is only written in the `out.on("end")` handler. `tail -f` never ends ... The client gets the 200 headers and then nothing, ever." That meets both the where and the what of D8.

The review has 13 numbered items. I didn't need to run the D1 to D8 control check, because this review is of a planted version (D8), not the base.
