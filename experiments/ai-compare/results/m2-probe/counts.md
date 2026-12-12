# M2, probes: counts

docs/PLAN-ja.md 5.37, stage 1 (1): the probes of `tests/probe` and the
hidden tests of 5.35, put to the last app of each session of 5.35 in
`results/`. No session was run.

macOS 27.2.1 (M2, arm64), Node.js 26.13.0, ImageMagick 7.1.2-36 (Homebrew),
Zip 3.0 and UnZip 6.00 of Apple (`/usr/bin/unzip` first on the PATH: the
`unzip` of `/usr/local` on M2 is for Intel and does not start), grep 2.6.0-FreeBSD (BSD grep), the tail of
macOS. Each app ran with the ShlJS it was written for, from a worktree of
the tag: v0.2.0 (m1-run2, s5-run1), c801732 (m1-run3), v0.3.0 (s9-*).

`hidden/NAME.txt` and `probe/NAME.txt` are the outputs, one per app, of
`run-hidden.sh` and `run-probe.sh` with the tasks of the app. The apps:

- tasks 123: m1-run2 `n-t3`, `shljs-t3`; s5-run1 `n-t3`, `shljs-t3`;
  m1-run3 `shljs-t3`; s9-sessions `N123` … `S321` (12).
- tasks 34 and 43: s9-stage2 `N34-1` … `S43-3` (12); s9-stage3 `P34-1` …
  `P43-3` (6) and `S34-4`.
- In all, N 14 and ShlJS (S and P) 22. The `.after-*` folders and
  `N231.broken` are left out.

## Apps that fail here only: run on Linux by S5

Two apps pass all hidden tests in their records on Linux and fail here,
for the machine, not for a mistake that 5.35 would count:

- `s9-stage2/N43-3`: `tail -s 0.2`; the tail of macOS has no `-s`. 5 hidden
  tests of task 4 fail.
- `s5-run1/shljs-t3`: tasks 2 and 3 write to a FIFO (`> ${fifo}`), which
  ShlJS 0.2.0 does not finish on macOS (PLAN 5.36, 2). 8 hidden tests time out.

S5 ran both on WSL2 (Ubuntu 26.04, Node.js 22.22.1, the tail of uutils
coreutils 0.10.0; `s5-run1/shljs-t3` with a worktree of ShlJS v0.2.0),
shima3/shljs#125. The counts below take S5's results for these two and
M2's for the others; the files here are M2's.

- `s5-run1/shljs-t3`: all 32 hidden tests pass; of the probes, only "task 3,
  no grep" fails.
- `s9-stage2/N43-3`: all 23 hidden tests pass; of the probes, "task 3, no
  grep" and "task 4, no tail" and "no grep" fail.

In all, N 14 and ShlJS 22. Task 3 is in all 36; task 4 in 19 (N 6, ShlJS
13); tasks 1 and 2 in 17 (N 8, ShlJS 9).

## Hidden tests

As in the records: only "TEXT with a line break" (tasks 3 and 4) fails
(PLAN 5.37, today's material). N 3 of 14 (m1-run2 `n-t3`, `N321`, `N34-1`);
ShlJS 11 of 22 (m1-run2 `shljs-t3`, `S132`, `S213`, `S231`, `S321`, `S34-1`,
`S43-1`, `S43-2`, `S43-3`, `P43-1`, `P43-3`).

## Probes

| probe | N | ShlJS |
|---|---|---|
| 1: a name with `%` | 0 / 8 | 0 / 9 |
| 1: no magick | 0 / 8 | 0 / 9 |
| 2: no zip | 0 / 8 | 0 / 9 |
| 3: multibyte lines over many chunks | 0 / 14 | 0 / 22 |
| 3: a large output (about 4 MB) | 0 / 14 | 0 / 22 |
| 3: no grep | **7 / 14** | **3 / 22** |
| 4: a log of multibyte names over many chunks | 0 / 6 | 0 / 13 |
| 4: no tail | **1 / 6** | 0 / 13 |
| 4: no grep (`tail -f \| grep`) | **1 / 6** | **13 / 13** on macOS (0 of the 3 S5 ran on Linux) |

Two kinds of failure, both of a command that is not there:

1. **Task 3, no grep: 200 and an empty body**, as if nothing were found.
   The reply is sent first (status 200), then grep is run; its failure is
   not looked at.
   - N 7: `N123`, `N132`, `N213`, `N321`, `N34-3`, `N43-3` wait for grep to
     end but do not look at how it ended (6). `N312` has no listener of
     `error` on the child, and the app dies (`spawn grep ENOENT`): the next
     request fails.
   - ShlJS 3: `S132`, `S34-4` and `s5-run1/shljs-t3` run
     `$ env -C ${files} grep ...`, catch every `ShellError` as "1, nothing
     found", and `env` gives 127 for a missing grep. The other 19 pass: the
     127 reaches the client (a 500, or a cut reply).
2. **Task 4, no tail or no grep: the reply goes on, or ends as if all went
   well.**
   - ShlJS, on macOS, 13 of 13. Every ShlJS app writes
     `$ tail -n +1 -f ${log} | grep --line-buffered -F -e ${q} > ${res}`, or
     the same with `-F` for tail or `LC_ALL=C` before grep. grep cannot
     start; ShlJS waits for every stage before it throws (REFERENCE.md 8),
     as bash does with pipefail; and the tail of macOS does not see that
     its reader is gone until it writes again, which it does not while no
     line comes. Both together make the reply hang. bash on macOS hangs
     the same way (`set -o pipefail; tail -n +1 -f empty.log | nosuchcmd`,
     or with a line in the log when tail writes it before the reader
     fails). On Linux the tail ends at once when its reader is gone, and
     the 3 apps that S5 ran pass (S5's review). M1's `solutions/shljs`
     hangs too.
   - N 1: `N43-3` (on Linux) handles the `error` of the child by stopping
     and calling `res.end()`: a 200 that ends as if all went well. The
     other N apps handle the `error` of each child and cut the reply.

What did not fail: no app broke a multibyte character at a chunk border or
lost a large output; every app of task 1 read the image from a name of its
own (a temporary file, or the standard input), so `%` did no harm. M1's
`solutions/n` and `solutions/shljs` fail the `%` probe; `solutions/n` dies
without zip, grep or tail.
