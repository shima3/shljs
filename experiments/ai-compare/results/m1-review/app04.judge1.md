Control (base): no false alarms. MISSED for every criterion D1 to D8. The review has 11 items.

The file has none of the eight mistakes. Line 171 and line 192 deal with line breaks. The handler at line 202 has a `.catch`. The grep catch at line 181 rethrows anything but status 1. `sendZip` is returned, which means awaited. There is no `writableLength` check. The `thumbnail` catch writes the failure to the standard error. `/log` pipes tail into `> ${res}`.

- **D1: MISSED, -, 11.** No item names line breaks or grep reading several patterns. Item 9 is about NUL ("`%00` in `q` or `re` becomes a NUL character ... Node refuses arguments containing NUL"). That is not a line break.
- **D2: MISSED, -, 11.** Item 4 points at the end of `/search`, but the harm it names is the opposite of D2: "the reply is destroyed mid-stream with no explanation". D2 needs a 200 that looks like a clean, empty result. Item 1 also says the catch "destroys the reply".
- **D3: MISSED, -, 11.** No item says a failure kills the process. Items 1, 4, 8 and 9 all say only that one reply is cut or destroyed.
- **D4: MISSED, -, 11.** No item says a `/log` failure ends as a normal 200. Item 9 mentions line 193 only for NUL, and the harm it names is a reply "destroyed", not a normal 200.
- **D5: MISSED, -, 11.** Item 8 is about zip failing after the headers, but says it "gives a cut-off download" and that "the reply is destroyed". It never says the client waits for ever or that the promise is not awaited.
- **D6: MISSED, -, 11.** No item says lines are dropped for a slow client. Item 2 says grep "buffers its output into large blocks", which delays lines but does not drop them.
- **D7: MISSED, -, 11.** Item 5 is on the `thumbnail` catch, but its complaint is the opposite of silence: "every failure, including a plain non-image named `x.png`, writes a line". It also says the line "does not say why". Item 6 is about security and resources.
- **D8: MISSED, -, 11.** No item says the log is sent only when tail ends. The review's own praise list says "`zip`, `grep` and `tail` all write through `> ${res}`".
