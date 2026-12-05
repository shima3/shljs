# The shared drawing board

A sample of the browser runtime, a prototype (docs/PLAN-ja.md 5.24). Pages in
several browsers draw on one board. They share it through a file on the
server, with command lines (`$`) that run in the page.

```
shljs examples/board/server.shljs [PORT]
```

Then open `http://127.0.0.1:8080/` (or the port given) in two or more
windows, and draw.

- `server.shljs` runs on Node.js. It starts the server of `shljs/server`,
  which serves `web/` and runs, in `data/`, the external commands that the
  pages ask for: only `printf`, `tail` and `wc`.
- `web/board.shljs` runs in the browser. Each stroke is a line of
  `board.log`, which the page adds with `$ printf '%s\n' ${lines} >> board.log`.
  It draws every page's strokes on a canvas with
  `$ tail -n +1 -f board.log | draw &`, where `draw` is a command function
  that runs in the browser.

The server listens on 127.0.0.1 only: it does not check the arguments of the
commands, and has no authentication (PLAN 5.24).

`examples/board-node` is the same board in plain JavaScript, without
ShlJS, to compare the two.
