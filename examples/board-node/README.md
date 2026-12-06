# The shared drawing board, in plain JavaScript

The board of `examples/board`, written without ShlJS, to compare the two.
It looks and works the same: pages in several browsers draw on one board,
kept in `data/board.log`, a segment of a stroke (`COLOR X0 Y0 X1 Y1`),
`stroke` (which begins a stroke) or `clear` on each line.

```
node examples/board-node/server.js [PORT]
```

- `server.js` (Node.js) serves `web/`, adds the strokes that a page posts
  to `/strokes` to the file, and sends every line to every page by
  Server-Sent Events (`/events`).
- `web/board.js` (the browser) posts its strokes with `fetch`, and draws
  the lines that come from an `EventSource`.

What differs from `examples/board`:

- The server has code of its own for the board: the routes, the check of
  each stroke, writing the file and sending each line to each page. In
  `examples/board`, the server only allows `printf` and `tail`, and
  the page does the rest with command lines; the file and `tail -f` take
  the place of the list of pages.
- A page that joins must not lose a stroke posted while it reads the
  board: the server reads the file and adds the page in the same line as
  the writes. In `examples/board`, `tail -n +1 -f` does this.
- The server checks what a page sends (a stroke must look like one). In
  `examples/board`, it only checks the command names and the files.
