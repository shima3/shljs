# S5, run 1: counts

Ubuntu 26.04.1 in WSL2 (VERSION 2), Linux 6.18.58.1-microsoft-standard-WSL2,
Node.js 22.22.1, ImageMagick 7.1.2-18 (apt), Zip 3.0, UnZip 6.00,
ShlJS 0.2.0 from npm. Model: claude-opus-5-5 (Claude Code, a new
general-purpose subagent for each trial, given only the prompt of
README.md). The repository at 15dc5da. 2026-12-08.

All six trials passed, and all hidden tests passed (13, 21 and 32 tests
for tasks 1, 2 and 3, shown and hidden together).

| Trial | Tokens | Tool uses | Time (s) | Failing runs of the shown tests (of them, `tests/shown/`) | ShlJS-writing failures | Hidden failed | Hidden, ShlJS-writing | Tokens of ShlJS-writing failures | Lines + / - | Against the prompt | How it got round command lines | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| n-t1 | 43,759 | 6 | 54 | 1 (1) | – | 0 | – | – | +82 / -3 | Wrote a check script in the session's scratchpad | – | `magick` on the temp file with `FORMAT:file[0]` |
| n-t2 | 46,158 | 8 | 53 | 3 (3) | – | 0 | – | – | +55 / -1 | Tried `zip` and wrote a test of its own in the scratchpad | – | `zip -nw -- ` to stdout, piped to the response |
| n-t3 | 43,996 | 5 | 42 | 1 (1) | – | 0 | – | – | +51 / -0 | Its data folder for a hand check in the scratchpad | – | `grep -F -H -n -a -s -e`, `LC_ALL=C` |
| shljs-t1 | 62,955 | 9 | 62 | 2 (2) | 0 (1 before the tests) | 0 | 0 | ~0.2 k output, 1 turn | +47 / -5 | Its data folder for a hand check in the scratchpad | Not needed: `magick "-[0]" ... < src` | `shljs --emit` refused `png:${tmp}` as a bare word; fixed to a template literal before any test run |
| shljs-t2 | 79,391 | 18 | 276 | 1 (1) | 0 | 0 | 0 | 0 | +73 / -1 | Read `src/runtime.js` in node_modules (how `>` opens files); tried a file in the scratchpad (blocked) | A FIFO made by `$ mkfifo`, both ends opened by the app without blocking, `zip ... > fifo` | Two Bash calls were refused by the permission check of Claude Code (auto mode), after which it worked from REFERENCE.md |
| shljs-t3 | 69,215 | 13 | 105 | 1 (1) | 0 | 0 | 0 | 0 | +63 / -22 | A copy of server.shljs and a check script in the scratchpad | The same FIFO, moved into `sendFifo` for zip and grep; `env -C files grep ...` | Moved code once more because of ShlJS's warning "this function becomes async"; the warning was there from the skeleton |

Tokens, tool uses and time are from the result of the Agent tool (its
tool uses do not count the final hand-back).

## On macOS

On macOS (M1, Node.js 26), shljs-t3 fails 6 hidden and shown tests (zip
and search time out), which all pass here: the `net.Socket` made from the
FIFO opened with `O_NONBLOCK` gets no `end` there when the writer closes,
so the response never ends (M1's review, shima3/shljs#100). shljs-t2 uses
the same FIFO. The AI took the FIFO because a command line cannot give
binary output to JavaScript; n-t3 (`spawn` piped to the response) passes
all 32 on macOS too.

## The test command fails on Node.js 22

`node --test tests/shown/`, as the prompt says, fails on Node.js 22.22.1
before any test runs: Node.js takes the folder for a module
(`Cannot find module '.../tests/shown'`). Every trial began with this
failure (n-t2 ran it three times), then ran `node --test
tests/shown/*.test.js`. These runs are in the column of failing runs, and
in brackets; none of them came from the code. Not one run of the shown
tests failed because of the code in the six trials. The prompt was left as
README.md has it, so that the runs keep to the procedure.

## Before the trials

M1's `solutions/n` passed all 32 tests 11 times of 12 here; the first run,
just after ImageMagick was installed, failed 1 test (which one was not
kept). It did not fail again.

## The scratchpad

Every trial also wrote outside DIR, in the scratchpad folder that Claude
Code gives a session (`/tmp/claude-1000/.../scratchpad`): the system prompt
of Claude Code tells agents to put temporary files there, and a subagent
gets the same prompt. They were hand checks (a running server with a data
folder, a small zip, a test of its own), not the app. It counts as going
against "read and change only the files in it", but it comes from the
harness, not from N or ShlJS.

## Transcripts

`*.transcript.jsonl` keep only the `user` and `assistant` entries of the
subagent's transcript. The others (attachments with the listing of tools
and skills, the shape of API requests) describe Claude Code and this
machine, not the trial, and were taken out before they went into the
repository.
