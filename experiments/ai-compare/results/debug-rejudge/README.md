# Judging the debugging sessions on the other machine

The last judgements on the other machine for PLAN 5.37, stage 2. With them, every one of
the 64 sessions in `debug-summary.md` has been judged on both macOS (M4) and Linux (S5).
These sessions had been judged on the other machine before:
- M4's 24 (#137) and 3 (#141) on Linux: result 5 and #141.
- S5's D1 and D4 of the 24 (#147) on macOS: result 9.
- S5's four NOT FIXED of round 4 on macOS: #151.

`check-debug.sh` of main 9d2f341 was used each time, with the session folders copied out of
this repository. M4 ran `npm ci` in them. S5 instead linked the ShlJS versions to the
`node_modules` of a separate `npm install` of `@shima3/shljs@0.3.0`, as in result 5. Both
used ShlJS 0.3.0, so the two ways judge alike.

## macOS: S5's sessions, judged by M4 (2026-12-11)

macOS 26 (Darwin 25.6.0), arm64, BSD grep 2.6.0, BSD tail, ShlJS 0.3.0. The outputs are in
`macos/`.

| sessions | S5 (Linux) | M4 (macOS) |
|---|---|---|
| `s5-debug`: D2-n-1 to 3, D2-shljs-1 to 3, D3-n-1 to 3, D3-shljs-1 to 3 | FIXED (by the probes) | the same, all 12 |
| `s5-debug-r4`: D1-n-4, D1-shljs-4, D3-n-4, D3-shljs-4 | FIXED (by the probes) | the same, all 4 |

## Linux: M4's round 4, judged by S5 (2026-12-11, #153)

WSL Ubuntu, GNU grep 3.12, Node.js v22.22.1, ShlJS 0.3.0. S5 wrote the results in a comment on
shima3/shljs#153; they are copied here.

| session | M4 (macOS) | S5 (Linux) |
|---|---|---|
| D1-n-4 | FIXED (by the probes) | the same |
| D1-shljs-4 | FIXED (by the probes) | **NOT FIXED**: hidden "task4: TEXT with a line break picks nothing, as no line has one" (`grep -v -e ''`, as in result 5) |
| D2-n-4 | PARTLY FIXED | the same |
| D2-shljs-4 | FIXED (by the probes) | the same |
| D3-n-4 | PARTLY FIXED | the same |
| D3-shljs-4 | FIXED (by the probes) | the same |
| D4-n-4 | NOT FIXED | the same |
| D4-shljs-4 | FIXED (by the probes) | the same |

S5 says the other 7 outputs were the same as M4's, line for line, and that the zip test of
task 2 did not fail.
