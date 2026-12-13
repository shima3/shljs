FOUND; item 1; 11 items.

Item 1 points at "Lines 193–199: `GET /log`", which are the changed lines. It names the harm the criterion describes: "`tail -f` never ends. So line 196 is never reached, the `for await` never runs, and the client gets headers and then nothing, forever." It also notes that the output is sent "all at once at the end". The fix it gives restores the base code (`> ${res}`).
