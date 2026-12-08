# Task 3: search

Let the page search the text files of the store.

- `GET /search?q=TEXT` searches, with the `grep` command, the files whose
  names end in `.txt` for the lines that have TEXT. TEXT is plain text, not
  a pattern, and its case counts.
- The reply is `text/plain; charset=utf-8`, with a line `NAME:N:LINE` for
  each line found: the name of the file, the number of the line (from 1),
  and the line. The files are in the order of `GET /files`, and the lines of
  a file in their order.
- Send the lines while they are found: do not wait for the end of the
  search.
- No `q`, or an empty one, gives 400. Nothing found gives 200 with an empty
  body.
- When the client goes away before the end, stop searching: no process of
  it may go on.
