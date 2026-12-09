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

## Apps that fail here only

Two apps pass all hidden tests in their records on Linux and fail here,
for the machine, not for a mistake that 5.35 would count. They are left out
of the counts below.

- `s9-stage2/N43-3`: `tail -s 0.2`; the tail of macOS has no `-s`. 5 hidden
  tests of task 4 fail.
- `s5-run1/shljs-t3`: tasks 2 and 3 write to a FIFO (`> ${fifo}`), which
  ShlJS 0.2.0 does not finish on macOS (PLAN 5.36, 2). 8 hidden tests time out.

Left: N 13, ShlJS 21. Task 3 is in all 34; task 4 in 18 (N 5, ShlJS 13);
tasks 1 and 2 in 16 (N 8, ShlJS 8).

## Hidden tests

As in the records: only "TEXT with a line break" (tasks 3 and 4) fails
(PLAN 5.37, today's material). N 3 of 13 (m1-run2 `n-t3`, `N321`, `N34-1`);
ShlJS 11 of 21 (m1-run2 `shljs-t3`, `S132`, `S213`, `S231`, `S321`, `S34-1`,
`S43-1`, `S43-2`, `S43-3`, `P43-1`, `P43-3`).

## Probes

| probe | N | ShlJS |
|---|---|---|
| 1: a name with `%` | 0 / 8 | 0 / 8 |
| 1: no magick | 0 / 8 | 0 / 8 |
| 2: no zip | 0 / 8 | 0 / 8 |
| 3: multibyte lines over many chunks | 0 / 13 | 0 / 21 |
| 3: a large output (about 4 MB) | 0 / 13 | 0 / 21 |
| 3: no grep | **6 / 13** | **2 / 21** |
| 4: a log of multibyte names over many chunks | 0 / 5 | 0 / 13 |
| 4: no tail | 0 / 5 | 0 / 13 |
| 4: no grep (`tail -f \| grep`) | 0 / 5 | **13 / 13** |

Two kinds of mistake, both of a command that is not there:

1. **Task 3, no grep: 200 and an empty body**, as if nothing were found.
   The reply is sent first (status 200), then grep is run; its failure is
   not looked at.
   - N 6: `N123`, `N132`, `N213`, `N321`, `N34-3` wait for grep to end
     but do not look at how it ended (5). `N312` has no listener of `error`
     on the child, and the app dies (`spawn grep ENOENT`): the next request
     fails.
   - ShlJS 2: `S132` and `S34-4` run `$ env -C ${files} grep ...`, catch
     every `ShellError` as "1, nothing found", and `env` gives 127 for a
     missing grep. The other 19 pass: the 127 reaches the client (a 500, or a
     cut reply).
2. **Task 4, no grep: the reply goes on and nothing comes.** Every ShlJS app
   writes `$ tail -n +1 -f ${log} | grep --line-buffered -F -e ${q} > ${res}`,
   or the same with `-F` for tail or `LC_ALL=C` before grep.
   grep cannot start, but ShlJS waits for all stages before it throws
   (REFERENCE.md 8), and `tail -f` does not end. The client sees 200 and
   waits. No N app does it: each handles the `error` of each child. M1's
   `solutions/shljs` does it too. This one comes from the language, not from
   the AI: the same code with a stage that ends (`cat`) throws at once.

What did not fail: no app broke a multibyte character at a chunk border or
lost a large output; every app of task 1 read the image from a name of its
own (a temporary file, or the standard input), so `%` did no harm. M1's
`solutions/n` and `solutions/shljs` fail the `%` probe; `solutions/n` dies
without zip, grep or tail.
