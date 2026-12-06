# The shared drawing board

A sample of the browser runtime, a prototype (docs/PLAN-ja.md 5.24). Pages in
several browsers draw on one board. They share it through a file on the
server, with command lines (`$`) that run in the page.

```
shljs examples/board/server.shljs [PORT] [--lan[=NAME,...]]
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
shrinks. When a page goes, the server stops its `tail -f`.
Without `--lan`, it listens on 127.0.0.1 only: it has no authentication,
and many addresses together can still go beyond the limits (PLAN 5.24,
5.27).

## On a LAN

```
shljs examples/board/server.shljs 8080 --lan
shljs examples/board/server.shljs 8080 --lan=board-pc,192.168.1.10
```

With `--lan`, the server listens on all the addresses of the machine
(`0.0.0.0`), and answers the pages that open it by the names given:
`http://board-pc:8080/` and `http://192.168.1.10:8080/` here, as the other
machines reach this one (PLAN 5.28). `--lan` alone takes the IPv4
addresses of the machine and its host name (`os.hostname()`). They
include the addresses of virtual switches (Hyper-V and WSL on Windows,
virtual machines on a Mac), which only this machine reaches. The server
prints the URLs it answers. The names follow `=`: `--lan board-pc` is an
error, so that a port is never taken for a name.

The Bonjour name of a Mac (`mac2021m1.local`, in System Settings, General,
Sharing) may differ from its host name: write it with `--lan=`. A `.local`
name may not be found from a machine without mDNS, such as Windows
without Bonjour: give the IP address too. Other names are refused, against DNS
rebinding. What remains:

- No authentication: anyone who can reach the port can draw, and clear the
  board.
- Plain HTTP: the lines of the board go unencrypted.
- Only the network keeps the machines outside the organization away: check
  that a firewall closes the port to the Internet.

Without `--lan`, another machine can still open the board through SSH:
`ssh -N -L 8080:127.0.0.1:8080 board-pc`, then `http://127.0.0.1:8080/`.
Use the same port on both sides, or the server refuses the `Host`.

`examples/board-node` is the same board in plain JavaScript, without
ShlJS, to compare the two.
