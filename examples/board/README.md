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
  pages ask for: only `printf` and `tail`.
- `web/board.shljs` runs in the browser. Each line of `board.log` is a
  segment of a stroke (`COLOR X0 Y0 X1 Y1`), `stroke`, which begins a
  stroke (from a press to its release), or `clear`. The page adds its lines
  with `$ printf '%s\n' ${lines} >> board.log`, and draws every page's
  strokes on a canvas with `$ tail -n +1 -f board.log | draw &`, where
  `draw` is a command function that runs in the browser; it also counts
  the strokes since the last `clear` (板の線).

The server runs only the command lines written in the `.shljs` files of
`web/`, with the values of their `${...}` (PLAN 5.26): a page cannot ask
for `tail /etc/passwd`. It limits the requests (PLAN 5.27): 64
running at once, 8 from one address (each page keeps a `tail -f`, so 8
pages from behind one NAT), 50 a second from one address, and `>>` to a
file of 10 MB or more. "消す" writes `board.log` anew with `>`, so it
shrinks. A page that has gone keeps its `tail -f` running, and counted,
until someone draws: on a quiet board, 8 reloads from one address leave
it unable to see or draw until another address draws (to be fixed by
stopping the commands of a request when the page goes, PLAN 5.27).
It still listens on 127.0.0.1 only: it has no authentication,
and many addresses together can still go beyond the limits (PLAN 5.24,
5.27).

`examples/board-node` is the same board in plain JavaScript, without
ShlJS, to compare the two.
