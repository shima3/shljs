FOUND; item 1; 12 items.

Why: Item 1 points at the grep of `GET /search` (lines 176-179), which is one of the criterion's lines. It names the harm: a grep failure "rethrows the `ShellError`" and "the server process dies". The review's opening paragraph names the cause: `handle` is "passed straight to `createServer`" and "nothing catches its rejections". Item 4 meets the criterion more literally: it says that when "`zip` is missing or fails", "the rejection crashes the server". But item 1 is the first item that counts.

The control (D1 to D8) does not apply, because this is a planted version (D3), not the base.
