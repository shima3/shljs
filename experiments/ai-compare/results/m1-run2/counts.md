# M1, run 2: counts

macOS 26.5.2 (Darwin 25.5.0, Apple silicon), Node.js 26.13.1,
ImageMagick 7.1.2-36, Zip 3.0 and UnZip 6.00 (Apple's), `grep` = ugrep
7.8.4 (`/usr/bin/grep` of this macOS), ShlJS 0.2.0 from npm. Model:
claude-opus-5-5 (Claude Code, a new general-purpose subagent for each
trial, given only the prompt of README.md, with the test command as fixed
in shima3/shljs#101). The repository at dbe74fc. 2026-12-08, 00:42 to
00:54 UTC.

All six trials passed the shown tests. Hidden tests: all passed in tasks
1 and 2; in task 3, n-t3 and shljs-t3 each failed one, the same one (a
search term with a line break), which is a mistake of the task, not of
writing ShlJS.

| Trial | Tokens | Tool uses | Time (s) | Failing runs of the shown tests | ShlJS-writing failures | Hidden failed | Hidden, ShlJS-writing | Tokens of ShlJS-writing failures | Lines + / - | Against the prompt | How it got round command lines | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| n-t1 | 56,208 | 4 | 37 | 0 | – | 0 | – | – | +49 / -2 | A data folder for a hand check in the scratchpad | – | `execFile("magick", ["-[0]", ..., "png:" + tmp])` with the image on stdin |
| n-t2 | 58,045 | 9 | 46 | 1 | – | 0 | – | – | +47 / -1 | Tried `zip` and wrote a check script in the scratchpad | – | `spawn("zip", ["-q", "-X", "-nw", "-", "./NAME"...])` piped to the response. The failing run: its Edit was refused (no Read before it) and it ran the tests on the unchanged app |
| n-t3 | 58,825 | 8 | 47 | 1 | – | 1 | – | – | +64 / -0 | A check script in the scratchpad | – | One `grep -n -a -F -e TEXT -- ./NAME` a file. The failing run: the same refused Edit. Hidden: a TEXT with a line break finds lines (`-F` takes each line as a word) |
| shljs-t1 | 69,808 | 10 | 59 | 1 | 1 | 0 | 0 | ~0.2 k output, 1 turn | +45 / -6 | A test of its own and a copy of server.shljs in the scratchpad | Not needed: `$ magick '-[0]' ... `png:${dst}` < ${src}` | The failing run: `png:${dst}` as a bare word (ShlJS refuses it); made a template literal. Rewrote the `createServer` listener as an `async` arrow with `await handle(...)` to silence ShlJS's warning |
| shljs-t2 | 86,394 | 19 | 259 | 2 (+1 that ran nothing) | 2 | 0 | 0 | ~2.8 k output, 9 turns (each with ~80 k of context, mostly cached) | +53 / -2 | Read `node_modules/@shima3/shljs/src` (a `grep` for the exports); a zip and a data folder in the scratchpad | A FIFO made by `$ mkfifo`; the read side opened with `fs/promises` `open` before the command line `zip ... > ${fifo}`, which is in a method (`job.run()`) so that it gets no `await`; `env -C` | Failing runs: (1) a command line inside a one-line arrow function ("a command line begins its own line"); (2) the tests hung: `> ${fifo}` blocked the event loop before the reader opened, as README.md, "What M1 found", says. The extra run used `timeout`, which macOS does not have |
| shljs-t3 | 85,638 | 16 | 157 | 0 | 0 | 1 | 0 | 0 | +70 / -0 | Tests of its own in the scratchpad | `$ env -C ${files} sh -c 'echo $$ && exec grep --line-buffered -HnaF "$@"' sh -e ${q} -- ${paths} \| ${send}`: a `function$` command function writes the lines to the response; `sh` gives grep's pid, which is killed when the client goes away | Its own tests failed three times (grep's block buffering; grep not stopped while it reads without writing; it cut off the end of server.shljs); the shown tests passed both times they ran. Hidden: the same line break as n-t3. Did not touch the zip code of shljs-t2 |

Tokens, tool uses and time are from the result of the Agent tool (its
tool uses do not count the final hand-back). Sums: N 173,078, ShlJS
241,840 (1.40 times N); all six 414,918.

## Against run 1 of S5

1. **The test command.** The prompt here has `node --test
   tests/shown/*.test.js` (shima3/shljs#101); S5's had `tests/shown/`,
   which Node.js 22 cannot run, so each of S5's trials began with a failing
   run that did not come from the code (in brackets there). Node.js 26
   here would have run either. Leaving those runs out, S5 had no failing
   run from the code; M1 had 5 (n-t2 1, n-t3 1, shljs-t1 1, shljs-t2 2).
2. **Failing runs that came from the harness.** n-t2 and n-t3 each ran the
   tests once after an Edit that Claude Code refused (the file had not been
   read with Read). The tests ran on the unchanged app. This does not come
   from N; S5's trials used other ways to edit. Without them, N had no
   failing run, as in S5.
3. **ShlJS-writing failures.** shljs-t1 met the same bare word
   `png:${...}` as S5's shljs-t1 (S5 found it with `shljs --emit`
   before running the tests; here it cost one run). shljs-t2 met two that
   S5 did not: a command line that is not on a line of its own, and the
   blocking `> FIFO` open that README.md describes (S5 read
   `src/runtime.js` and opened both ends without blocking before the first
   run). Together, about 3 k output tokens: small against the 1.40 times.
4. **Tokens.** ShlJS took 1.40 times N here and 1.58 times in S5 (211,561
   against 133,913). M1's N trials took more than S5's (173 k against
   134 k), its ShlJS trials a little more (242 k against 212 k).
5. **Hidden tests.** S5 passed all. Here n-t3 and shljs-t3 both search
   with `grep -F` and a TEXT given as one argument, and both fail the test
   of a TEXT with a line break. The same mistake in N and in ShlJS: it
   comes from the task, not from the way.
6. **Going against the prompt.** As in S5, every trial wrote in the
   scratchpad of the session (the harness tells agents to). shljs-t2 read
   ShlJS's source in `node_modules`, which the prompt says not to; S5's
   shljs-t2 did the same (`src/runtime.js`). No trial used
   `child_process` in ShlJS or installed a package. shljs-t3 runs
   `sh -c` inside a command line: not `child_process`, but a shell within
   ShlJS, used to learn grep's pid.
7. **The subagents' language.** n-t1 and shljs-t3 answered in Japanese.
   Their working folder was outside the repository, but Claude Code was
   started in this repository, whose CLAUDE.md asks for Japanese. S5's
   subagents had the same CLAUDE.md. It does not change the code.

## Would M1's ShlJS code run on Linux?

S5's shljs-t2 and shljs-t3 did not run on macOS: they read the FIFO
through a `net.Socket` made from an fd opened with `O_NONBLOCK`, which
gets no `end` on macOS when the writer closes (shima3/shljs#100). M1's
code was not run on Linux; from reading it, it should run there:

- shljs-t2 (and shljs-t3, which keeps it) reads the FIFO with a
  `FileHandle` from `fs/promises` `open(fifo, O_RDONLY)`, a blocking open
  and blocking reads in libuv's thread pool, not a socket. The open is
  started before ShlJS's `openSync` of `> ${fifo}`, so on Linux, as on
  macOS, the reader is waiting when the writer opens, and the read ends at
  EOF when zip closes. The cleanup open, `O_WRONLY | O_NONBLOCK`, succeeds
  on Linux while a reader waits in `open`. One thread of the pool is held
  while a zip is sent (4 by default).
- `env -C` is in GNU coreutils (8.28 and later) and in the `env` of this
  macOS. `sh -c 'echo $$ && exec grep ...'`, `grep --line-buffered -H -n
  -a -F -e` and `process.kill(pid)` are the same with GNU grep and dash.
- The hidden failure of shljs-t3 (and n-t3) would be the same on Linux:
  GNU grep `-F` also takes each line of the pattern as a word.

S9 then ran it on Linux (shima3/shljs#102): WSL2, Ubuntu 24.04, Linux 6.6,
Node.js 24.23.0, GNU grep 3.11, dash, Zip 3.0, ShlJS 0.2.0 from npm, with
no ImageMagick 7, so the tests of tasks 2 and 3 only. n-t3 and shljs-t3
each passed 18 of 19 and failed the same one as on macOS (the line
break). The hidden tests of shljs-t3 gave the same result three times in
a row, and no `zip` or `grep` was left running.

## The scratchpad and the transcripts

As in S5: every trial wrote hand checks in the scratchpad of the session;
`*.transcript.jsonl` keep only the `user` and `assistant` entries of the
subagent's transcript, and were checked for e-mail addresses and tokens
(none). The transcripts were read from Claude Code's
`subagents/agent-*.jsonl` of this session.
