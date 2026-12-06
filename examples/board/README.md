# The shared drawing board

A sample of the browser runtime, a prototype (docs/PLAN-ja.md 5.24). Pages in
several browsers draw on one board. They share it through a file on the
server, with command lines (`$`) that run in the page.

```
shljs examples/board/server.shljs [[ADDR]:PORT ...]
```

Then open `http://127.0.0.1:8080/` (or the URL that it prints) in two or
more windows, and draw. Ctrl-C stops it.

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
shrinks. When a page goes, the server stops its `tail -f`.
With `PORT` alone (8080 by default), it listens on 127.0.0.1 only: it has
no authentication, and many addresses together can still go beyond the
limits (PLAN 5.24, 5.27).

## On a LAN

```
shljs examples/board/server.shljs :8080
shljs examples/board/server.shljs 192.168.1.10:8080 10.8.0.2:9090
shljs examples/board/server.shljs board-pc:8080
```

Each argument is a place to listen (PLAN 5.28), one or more:

- `PORT`: 127.0.0.1 only, as above.
- `:PORT`: all the addresses of the machine.
- `ADDR:PORT`: that address only (`[::1]:8080` for IPv6), so that each
  address can have a port of its own.
- `NAME:PORT`: the address that `NAME` is found at, and the pages that open
  the board by that name. Another machine can open it only if it finds the
  name too (DNS, `/etc/hosts`, mDNS): a `.local` name may not be found from
  Windows without Bonjour. If the name has several addresses, the board
  listens on the first that the lookup gives, which may be one of a
  virtual switch: then give `ADDR:PORT` (S9's review, shima3/shljs#73).

The server prints the URLs to open, from this machine and from others.
With `:PORT`, they include the addresses of virtual switches (Hyper-V and
WSL on Windows, virtual machines on a Mac), which only this machine
reaches. If another machine cannot open the board, the firewall of the
board's machine may block node: let it through.

The server answers a page that opened it by an address it listens on, or
by a `NAME` given; it refuses other names, against DNS rebinding, and
prints each refused name once. What remains:

- No authentication: anyone who can reach the port can draw, and clear the
  board.
- Plain HTTP: the lines of the board go unencrypted.
- Only the network keeps the machines outside the organization away: check
  that a firewall closes the port to the Internet.

Without listening on the LAN, another machine can still open the board
through SSH:
`ssh -N -L 8080:127.0.0.1:8080 board-pc`, then `http://127.0.0.1:8080/`.
Use the same port on both sides, or the server refuses the `Host`.

`examples/board-node` is the same board in plain JavaScript, without
ShlJS, to compare the two.
