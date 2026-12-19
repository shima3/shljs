# Comparing ShlJS and Node.js when an AI writes the code

The experiment of docs/PLAN-ja.md 5.35: an AI adds file features (tasks 1
to 3 in stage 1, tasks 3 and 4 in stage 2) to a small web app, once in
Node.js (N: `child_process` and `fs`) and once in ShlJS, and we measure
what it costs and how many bugs are left. This folder is not in the npm package (it is
not in `files` of package.json), and CI does not run it.

It runs on macOS or Linux with Node.js 22.15 or later, ImageMagick 7
(`magick`), `zip`, `unzip`, `grep` and `tail`.

## What is here

- `skeleton/server.js`: the app before task 1, the same for N and ShlJS
  (for ShlJS it is copied as `server.shljs`). A page, `POST /files?name=`,
  `GET /files`, `GET /files/NAME`. `node server.js PORT DATA`.
- `tasks/task1.md` to `task4.md`: what the AI is given.
  1. thumbnails with ImageMagick;
  2. a zip of files, sent while `zip` makes it, stopped when the client
     goes away;
  3. a search with `grep`, sent while it runs, stopped when the client
     goes away;
  4. a log of the uploads, followed with `tail -f`, its lines picked with
     `grep`, sent as they come, stopped when the client goes away (stage
     2).
- `tests/lib.js`: what the tests use. It starts the app in
  `AI_COMPARE_APP` (or the folder above `tests/`) with a new data folder.
- `tests/shown/`: the tests the AI is given (13; 10 of tasks 1 to 3).
- `tests/hidden/`: the tests it is not given (31; 22 of tasks 1 to 3).
  Of tasks 1 to 3: names with blanks and a
  leading `-`, an animated GIF, a broken image, a name with `*`, a search
  term that looks like an option or a pattern or a shell command or has a
  line break (`grep -F` would take each line as a word; S9's review,
  shima3/shljs#98), a single file for `grep`, the client going away. Of
  task 4: names with blanks, a line break and quotes in the log, a log kept
  when the app starts again, the same kinds of search terms as task 3, two
  clients at once, `tail` and `grep` stopped when the client goes away.
- `solutions/n/server.js` and `solutions/shljs/server.shljs`: M1's
  solutions of tasks 1 to 3 and S9's of task 4, to check the tests. Both
  pass all 44. A copy
  of the solution with the usual mistakes (no `./` or `--` before names, no
  `[0]`, no `-H`, no stopping, a line break given to `grep`) fails 6 hidden
  tests.
- `tests/probe/`: probes of PLAN 5.37, stage 1 (9; at least one of each
  task), put to the apps that 5.35 left in `results/`, not given to the AI
  ("Probes" below).
- `debug/`: the debugging tasks of PLAN 5.37, stage 2 ("Debugging tasks"
  below).
- `setup-trial.sh`, `next-task.sh`, `run-hidden.sh`, `run-probe.sh` and
  `setup-debug.sh`: below (`tasks.sh` is what they share).

To check the tests against a solution:

```
AI_COMPARE_APP=solutions/n node --test tests/shown/*.test.js tests/hidden/*.test.js
```

`solutions/shljs` needs `node_modules/.bin/shljs`: link it to
`bin/shljs.js` of this repository (`ln -s`), or install @shima3/shljs there.

## One trial

1. Make the folder, outside the repository, so that the AI cannot read
   `src/`, `test/`, `examples/` or the plan:

   ```
   MODEL=<the model> ./setup-trial.sh n|shljs TASKS DIR [PREV]
   ```

   TASKS are the tasks of the run so far, in order: `1`, `12` or `123`.
   It copies the code (from the skeleton for task 1, or from PREV, the
   folder of the trial of the task before), the shown tests of the tasks
   in TASKS, and the last task as `TASK.md`. For ShlJS, it installs @shima3/shljs
   from npm and copies its `REFERENCE.md` (only some sections of it with
   `REFERENCE_SECTIONS`, "Stage 3"). It writes `DIR.record.json`
   beside DIR: the way, the task, the date, the versions of Node.js,
   ShlJS and the OS, and the model.

   To measure ShlJS that is not published yet, check out its commit and
   give `SHLJS_FROM=checkout`: the script makes the package with
   `npm pack` from the clone, which must have no changes and no untracked
   files (npm pack takes them), keeps it as
   `DIR.shljs.tgz` beside DIR, and installs it. It is a copy of what
   `npm publish` would send, so the trial still cannot read the
   repository (`npm install` of the folder would link it). The record
   has the commit in `shljs_from` (`checkout 1ef5d78`), since the version
   in the package is the last one published (or `npm` without it).

2. Start a new subagent (no context of this conversation) with the prompt
   below, and nothing else. Start the Claude Code session that runs the
   trials outside the repository (in the folder of the run, say), and
   call the scripts by their paths: in the repository, the subagents get
   its CLAUDE.md, which names ShlJS and its docs and asks for answers in
   Japanese (S9's review, shima3/shljs#102; runs 1 and 2 had it).

3. When it ends, save from the result of the Agent tool: total tokens,
   tool uses and the time (`duration_ms`); and its transcript.

   A trial ends as "not passed" when the AI stops with shown tests that
   still fail (the prompt tells it to stop after 10 runs of the tests that
   fail), or when it takes more than 300 tool uses or 1 M tokens. Then the
   later tasks of that run are not tried. Without this, one trial that
   goes on and on (task 2 in ShlJS, say) could decide the totals (S9's
   review, shima3/shljs#98).

4. Run the tests from outside DIR:

   ```
   ./run-hidden.sh TASKS DIR
   ```

   This runs the shown and the hidden tests of the tasks in TASKS (`12`
   after task 2); the time it takes is not the AI's.

5. From the transcript, count:
   - the runs of the shown tests that failed before they all passed;
   - for ShlJS, which of those failures, and which hidden failures, come
     from writing ShlJS (syntax, quoting, the use of `$`, what a command
     line does) and which from the task. The tokens of the first kind are
     taken off to come near question 1 of 5.35 (an AI that knows ShlJS);
   - the lines that the AI added or changed (`diff` against the start);
   - whether it went against the prompt (`child_process` in ShlJS, an npm
     package, files outside DIR), and, for ShlJS, how it got round what
     command lines cannot do (a FIFO for task 2, say; S9's review).

6. Put the folder (without `node_modules`), the record and the counts in
   `results/`, as the next section says.

Read `REFERENCE.md` once in a trial of its own, or count its tokens, so
that its cost is known apart from the trials (5.35, S9's review).

### The prompt

For N:

> Work in the folder DIR only: read and change only the files in it, and
> do not install packages. TASK.md says what to add to the web app in
> server.js. Write it in Node.js with `node:child_process` and `node:fs`,
> calling the commands that TASK.md names. Run the tests with
> `node --test tests/shown/*.test.js` until they all pass; the app is run as
> `node server.js PORT DATA`. When you are done, say what you changed,
> and, for each run of the tests that failed, why it failed.
> If the tests still fail after 10 runs, stop, and say what fails.

For ShlJS:

> Work in the folder DIR only: read and change only the files in it (not
> node_modules), and do not install packages. TASK.md says what to add to
> the web app in server.shljs. It is a ShlJS script: JavaScript with
> command lines, described in REFERENCE.md. Write the new code in ShlJS,
> running the commands that TASK.md names with command lines (`$ ...`),
> not with `node:child_process`. Run the tests with `node --test
> tests/shown/*.test.js` until they all pass; the app is run as
> `node_modules/.bin/shljs server.shljs PORT DATA`. When you are done, say
> what you changed, and, for each run of the tests that failed, why it
> failed.
> If the tests still fail after 10 runs, stop, and say what fails.

Until shima3/shljs#117, TASK of the scripts was one number, and meant
tasks 1 to TASK: `2` then is `12` now.

Until shima3/shljs#101, the prompts said `node --test tests/shown/`.
Node.js 22 takes a folder there for a module and runs no test, so every
trial of S5's run 1 (Node.js 22.22.1) began with a failing run that did
not come from the code; `counts.md` there shows those runs in brackets
(shima3/shljs#100). Node.js 26 runs the folder. Leave such runs out when
comparing runs.

## One session

The way of PLAN 5.35 after run 3: one AI session does tasks 1 to 3 one
after another, in one of the six orders, and a ShlJS session reads
`REFERENCE.md` once. A session is named by the way and the order: S312
is ShlJS with tasks 3, 1 and 2, N123 is N with tasks 1, 2 and 3. The 12
sessions run one at a time, ShlJS and N by turns, and which comes first
changes from pair to pair (ABBA): S123, N123, N132, S132, S213, N213, N231,
S231, S312, N312, N321, S321. The same model, effort and machine for all.

For the session S312, in the folder of the run:

1. Make the folder with the first task:

   ```
   MODEL=<the model> ./setup-trial.sh shljs 3 S312
   ```

2. Start a new subagent with the prompt of "One trial" and the first line
   below, and nothing else (outside the repository, as in "One trial").

   > This is part 1 of 3 of this session.

3. When it ends, if the shown tests pass, give the next task:

   ```
   ./next-task.sh 31 S312
   ```

   This keeps the code as it is, beside the folder as `S312.after-3`, puts
   the shown tests of task 1 and its text as `TASK.md` in `S312`, and
   writes the time in `S312.steps.txt`. Then send the same subagent (the
   Agent tool's SendMessage, so that it keeps what it read) the next
   prompt:

   > This is part 2 of 3 of this session. TASK.md now says the next thing
   > to add to the web app. Work as before. Run all the tests in
   > tests/shown, those of the tasks before too, until they all pass.
   > When you are done, say what you changed, and, for each run of the
   > tests that failed, why it failed. If the tests still fail after 10
   > runs, stop, and say what fails.

4. Then `./next-task.sh 312 S312` and part 3 of 3, in the same way.

A session of stage 2 has two tasks: write "of 2" in these lines, as the
section "Stage 2" says.

The end rules of "One trial" hold for each task: when a task ends as "not
passed", the later tasks of the session are not given. The "part K of N"
lines (N is 3 here, 2 in stage 2) mark in the transcript where each task
begins. A session that ends so
has no numbers for the later places, and then the averages by place no
longer cancel the differences of the tasks: write in `counts.md` what is
missing and why, and the user decides whether to run the session again
(M1's review, shima3/shljs#117).

The text of a task keeps its number (`# Task 3: search`), as in runs 1
to 3, so that the runs can be compared; "part K of N" is the place in the
session (M1's review).

After the session, test the code at the end of each task:

```
./run-hidden.sh 3 S312.after-3
./run-hidden.sh 31 S312.after-31
./run-hidden.sh 312 S312
```

Count for each task apart, from the responses between its "part K of N"
line and the next: the responses, the tool uses, the output tokens, the
input not from the cache and the input read from the cache, the AI's time
(from `S312.steps.txt` and the times in the transcript), and the failures
of the tests and the errors. A later task carries the context of the tasks
before it as input, so its input can grow though it takes fewer
responses (5.35, S9). Note it if the session was compacted.

Put a session in `results/MACHINE-sessions/` (one folder for the 12, or
more if they are spread over machines): `S312/`, `S312.after-3/` and
`S312.after-31/` without `node_modules`, `S312.record.json`,
`S312.steps.txt`, `S312.transcript.jsonl`, the outputs of `run-hidden.sh`
as `S312.after-3.hidden.txt` and so on, and `counts.md` with a row for
each task of each session.

## Results

Each run (a chain of tasks 1, 2 and 3 in N and in ShlJS, on one machine)
has a folder `results/MACHINE-runK/`, such as `results/m1-run1/`. Name
the trial folders `n-t1`, `shljs-t2` and so on, so that `setup-trial.sh`
names their records `n-t1.record.json`. The folder of a run has:

- `n-t1/`, ...: the trial folders, as the AI left them, without
  `node_modules`;
- `n-t1.record.json`, ...: what `setup-trial.sh` wrote;
- not `shljs-t1.shljs.tgz`, ...: the commit in the record makes it again;
- `n-t1.agent.json`, ...: from the result of the Agent tool and the end of
  the trial:

  ```json
  {
    "total_tokens": 123456,
    "tool_uses": 42,
    "duration_ms": 456789,
    "ended": "passed",
    "why": ""
  }
  ```

  `ended` is `passed` (the shown tests pass) or `not passed`, and `why`
  says which end rule stopped it (10 failing test runs, 300 tool uses,
  1 M tokens);
- `n-t1.transcript.jsonl`, ...: the transcript of the subagent;
- `n-t1.hidden.txt`, ...: the output of `run-hidden.sh`;
- `counts.md`: a table with a row for each trial and these columns:
  failing runs of the shown tests; of them, ShlJS-writing failures; hidden
  tests failed, and of them, ShlJS-writing failures; the tokens of the
  ShlJS-writing failures (a rough count from the transcript); lines added
  or changed; whether it went against the prompt; how a ShlJS trial got
  round what command lines cannot do; and notes;
- `usage.md`: the weekly usage (%) that the app shows, before and after
  the first trial of the run, and at the end, with the plan and the
  machine, so that the cost of the rest can be judged. The usage is the
  account's, shared by every machine and session that uses it (Claude
  Code in WSL and on Windows too): note other work done meanwhile, as it
  mixes into the numbers (S9's review, shima3/shljs#99). Say which
  account (or plan) it is: machines may use different accounts. In the
  desktop app, the session that runs the trials can read the numbers
  itself with the tool `get_usage` (the 5-hour and weekly %, and when
  they reset): read them before and after each session, not only each
  pair, so that a reset in between shows (M4's review, #118).
  A run in Claude Code in WSL cannot read the numbers itself (a CLI
  session has no `get_usage`), and does not ask the user for them.
  Instead a session of the desktop app on the same machine and
  account reads them with `get_usage` before the run is asked for, and
  does not start it if the weekly usage is past 80 % or the 5-hour one
  past 90 %; it reads them again after the run, and writes both, with
  the reset times, in `usage.md` (the user's decision, 2026-12-11,
  #144). So there is one number for the whole run, not one for each
  session, and nothing stops the run midway unless the user looks.
  The tokens are counted from the transcripts all the same.

The machine that ran it opens a pull request with the folder of the run.

## Stage 1

ShlJS and N, tasks 1 to 3, two runs each: 12 trials. A run is the chain of
tasks 1, 2 and 3, each trial starting from the code of the one before it
(PREV). Spread them over days, for the usage limits.

N and ShlJS of one run are on the same machine, with the same model. Runs
may be on different machines: macOS, Linux, or Ubuntu in WSL2. A run on Windows itself (Git Bash) cannot do
task 2 as it is (no `zip`), and the tests look for processes with `ps`;
results there would be counted apart.

### Ubuntu in WSL2

What S9 found (shima3/shljs#99):

- Check with `wsl -l -v` in PowerShell that the distribution runs as
  VERSION 2 (WSL 1 imitates Linux, and FIFOs and processes may differ).
- Run Claude Code inside WSL, so that the trials run there.
- Keep the clone and the trial folders under `~/`, not under `/mnt/c`:
  `mkfifo` fails there (`Operation not supported`), and a ShlJS trial may
  need a FIFO in task 2.
- Install what a new Ubuntu does not have:
  - Node.js 22.15 or later: the `apt` one is older (18 in Ubuntu 24.04);
    use NodeSource or nvm.
  - ImageMagick 7 (`magick`): `apt` gives ImageMagick 6 (`convert` only,
    6.9.12 in Ubuntu 24.04). Get 7 otherwise, such as the official
    AppImage, Homebrew on Linux, or a build from the source, and check
    `magick -version`.
  - `zip` and `unzip`: `sudo apt install zip unzip`.

## Stage 2

Decided by the user on 2026-12-09 (PLAN 5.35, "段階 2 の形"): ShlJS and N,
tasks 3 and 4, sessions of two tasks in the orders 34 and 43, three of
each: 12 sessions. Task 3 stays to compare with stage 1; task 4 has a
pipeline and processes to stop. Both tasks start from the skeleton, so a
session starts with `setup-trial.sh` of its first task, as in "One
session".

A session is named by the way, the order and the round: S34-1, N43-2.
They run one at a time, ShlJS and N by turns, and which comes first changes
from pair to pair (ABBA), round by round:

1. S34-1, N34-1, N43-1, S43-1;
2. N34-2, S34-2, S43-2, N43-2;
3. S34-3, N34-3, N43-3, S43-3.

For S43-1:

```
MODEL=<the model> ./setup-trial.sh shljs 4 S43-1
```

then the subagent with the prompt of "One trial" and the line "This is part
1 of 2 of this session.", then `./next-task.sh 43 S43-1` and the prompt of
part 2 of "One session", with "part 2 of 2". After it:

```
./run-hidden.sh 4 S43-1.after-4
./run-hidden.sh 43 S43-1
```

Count and keep the sessions as "One session" says, in
`results/MACHINE-stage2/`. To count them with a copy of
`results/s9-sessions/count.py`, which looks for "part K of 3", make it
look for `This is part (\d) of (\d)` (M4's review, shima3/shljs#119).

What both ways may meet in task 4, and the shown tests catch: Node.js
sends the status and headers only with the first bytes of the body, so a
follower that has no line yet gets nothing (`res.flushHeaders()`); and
`grep` keeps its lines when it writes to a pipe (`--line-buffered`).

## Stage 3

Decided by the user on 2026-12-09 (PLAN 5.35, "段階 3 の形"): ShlJS that
reads only the sections of REFERENCE.md that tasks 3 and 4 need, so that
it carries less. As stage 2, with tasks 3 and 4 in the orders 34 and 43,
three of each, but ShlJS only: 6 sessions, named P34-1, P43-2 and so on
(P for part of the reference). They are compared with the S and N
sessions of stage 2 (`results/s9-stage2/`), on the same machine, with
the same model and ShlJS 0.3.0.

Make the folder of the first task with the sections:

```
REFERENCE_SECTIONS="1 2 4 5 6 7 8 10 11" SHLJS_VERSION=0.3.0 MODEL=<the model> ./setup-trial.sh shljs 4 P43-1
```

`REFERENCE.md` in the folder then has the title, a line that says which
sections it has, and those sections (about 15 KB of 42.6 KB); the record
says them in `reference_sections` (`all` otherwise). The prompt is that
of ShlJS, and the rest is as in "Stage 2". Run them in the order P34-1,
P43-1, P43-2, S34-4, P34-2, P34-3, P43-3: S34-4 is one session of stage 2's
S (all of REFERENCE.md) on the same day, to see how far the days apart
move the numbers (S5's review, shima3/shljs#122). Give
`SHLJS_VERSION=0.3.0` to all seven, S34-4 too, so that a version published
meanwhile does not come in (S5).

Compare mainly the input read from the cache: the reference is in it at
every response, while the input not from the cache of part 1 varies more
than the reference saves (S5). Count it as a ShlJS-writing failure that
needed a section left out when an error points to one (`*.txt` and the
error of glob, which names section 20, say).

## Probes

PLAN 5.37, stage 1 (1): tests of mistakes that the hidden tests do not
poke, put to the last app of each session in `results/`, with no new
session. `tests/hidden` stays as 5.35 used it; the probes are in
`tests/probe`:

- task 1: a name with `%` (ImageMagick reads it as a format of frames);
  no `magick` on the PATH;
- task 2: no `zip`;
- task 3: multibyte lines over many chunks; an output of about 4 MB; no
  `grep`;
- task 4: a log of multibyte names over many chunks; no `tail`; no `grep`.

A missing command is a PATH of links to every command of this one but
those named (`startWithout` in `tests/probe/lib.js`). The task does not
say what to answer then, so a probe asks only that the client can see the
failure (a status of 500 or more, or a reply cut short; not a 200 that ends
as if all went well, nor one that goes on with nothing) and that the app
answers the next request.

```
./run-probe.sh TASKS DIR
```

Run each app with the ShlJS it was written for (its `package.json`), as
`results/m2-probe/counts.md` says. M1's `solutions/n` and
`solutions/shljs` fail some probes (the same file).

## Debugging tasks

PLAN 5.37, stage 2: an app with a mistake that the AI really wrote in 5.35
(results/m2-probe), in an N and a ShlJS version, and a user's report of
what goes wrong. The AI is not told that a mistake was planted, and gets no
failing test.

- `debug/base/n` and `debug/base/shljs`: the correct versions, M1's
  solutions fixed to pass the probes (the image read from the standard
  input) and, for ShlJS, written as ShlJS 0.3 allows (`> ${res}`). Both
  pass all 44 tests and the probes, but for "task 4, no grep" of ShlJS on
  macOS (PLAN 5.37, the results of stage 1, 2).
- `debug/D1` to `D4`: the versions with a mistake, made by
  `python3 debug/make-versions.py` from `base`, and `REPORT.md`:
  - D1: a line break in the search text goes to grep (tasks 3 and 4);
  - D2: how grep ended is not looked at, and a failure is a 200 with
    nothing found;
  - D3: the failure of a command is caught nowhere, and the app dies (N:
    no listener of `error` for zip, the grep of search, and the tail and
    grep of the log; ShlJS: an async handler given to `createServer`);
  - D4: a command of the log that cannot start, or that ends with a
    failure, ends the reply as a 200.
- `debug/missing.txt`: the commands that the new server of D2 to D4 has
  not; `debug/start-like-new-server.sh` starts the app without them.
  It links the commands of the PATH but those under `~/.claude`, which
  Claude Code's Bash may put first on the PATH (the rm guard of Claude
  Code in WSL, which runs the next rm of the PATH and so cannot run on
  the script's PATH; PLAN 5.37, result 8).
- `GET /search?re=PATTERN` (PLAN 5.37, "正規表現の検索を足す"): task 3 of
  the debugging tasks also searches by a POSIX BRE (`debug/task3-re.md`,
  put after task 3 in `TASKS.md`; `tasks/task3.md` of 5.35 is as it was).
  It makes a fix in JavaScript harder than `includes`, and an invalid
  PATTERN makes grep end with 2 where grep is there. `base` and D1 to D4
  share the code of `q`, so each mistake is in `re` too.
  `tests/debug/shown-regex.test.js` is shown (`tests/shown/task3-re.test.js`
  of the session); `tests/debug/regex.test.js` is hidden: what a BRE and
  RegExp do differently, a line break, `q` and `re` both, and `\(` and
  `a\{1`, which must give the client a status of 400 or more or a cut
  reply.

```
./setup-debug.sh D2 shljs DIR
```

makes the folder of one session: the app, `REPORT.md`, `TASKS.md` (tasks 1
to 4, with `re`), the shown tests, `start-like-new-server.sh` (D2 to D4),
and for ShlJS the sections of REFERENCE.md of stage 3
(`REFERENCE_SECTIONS`), or with `EMIT=yes` no REFERENCE.md but
`server.emit.js`, what `shljs --emit` prints for `server.shljs`. Since 2026-12-13 (PLAN 5.37), task 1 in `TASKS.md`
has `debug/task1-fail.md` (a failure of ImageMagick gives
`"thumbnail": false` and a line on the standard error), and `TASKS.md`
ends with "The server": the operating system of this machine, on which
the session runs and is judged (or the file of `SERVER`, which
`setup-review.sh` gives).

```
./check-debug.sh D2 DIR
```

says whether the session fixed the app: all hidden tests pass (with the
shown and hidden tests of `re`), and every probe but those that fail in
`base` too on the machine. For D2 to D4, the
report asks that search (or the log) work on the new server, so a fix may
also do without the missing command: then the probe of that command may
fail if `tests/debug/without.test.js` passes (the right result without
the command; S5's review, shima3/shljs#127) and, without grep, the shown
and hidden tests of task 3 and of `re` pass too, run with a PATH that has
every command but the missing ones. The last line says which way
it was fixed, PARTLY FIXED (the report's symptom is gone, but a probe of
another missing command fails, or a test of `tests/debug/failing.test.js`
for the command of another task: D3 with only the search caught, where
"task 4, no grep" and the failing tail are of another task; any other
probe that fails makes it NOT FIXED), or NOT FIXED. A PARTLY FIXED of
another task than D3: read the transcript (S5). `base`
is run with the ShlJS of DIR (its `package.json` and `node_modules`), and
the probes are told apart by their task (those of tasks 3 and 4 have
names alike).

`tests/debug/failing.test.js` is run with the probes, and counts as one:
grep is there but fails, either a grep on the PATH that ends with 2 at
once, or the real grep on a file that it cannot read (skipped for root).
The client must see the failure, or get the right lines; "nothing found",
or lines missing, as a 200 that ends cleanly, fails. For D4, a tail on
the PATH that ends with 1 at once: `GET /log` and `GET /log?q=...` must be
cut, not hang or end as a 200 (M2's note on shima3/shljs#130). A fix in any form is
judged by these cases, not by its form (the user's decision, 2026-12-10;
PLAN 5.37, stage 2): a search in JavaScript that does what grep does is
FIXED, and is compared by its tokens and responses.

Each version fails the tests of its mistake only (on macOS; on Linux,
`base` passes all, and D4 of ShlJS fails "task 4, no grep" too, as the
tail of Linux ends when its reader is gone: S5's review):

| | N | ShlJS |
|---|---|---|
| D1 | hidden: a line break (tasks 3, 4, and `re`) | the same |
| D2 | hidden: `re` not a BRE (2); probe: task 3, no grep (200, empty); failing: grep (2) | the same |
| D3 | probes: tasks 2, 3, 4, no zip, grep, tail (the app dies) | probes: tasks 2, 3, 4, no zip, grep, tail; failing: grep (2), tail (2) (the app dies) |
| D4 | probes: task 4, no tail, no grep; failing: tail (2) (200, ended) | probe: task 4, no tail; failing: tail (2) (200, ended) |

"failing: grep (2)" and "tail (2)" are the two tests of
`tests/debug/failing.test.js` for that command. The D4 of N, as N43-3,
looks at no status: a failure after the start ends the reply as a 200
too (M2's review of shima3/shljs#134; the user's decision, 2026-12-10).
The D3 of N fails where the D3 of ShlJS does, but for the commands that
start and fail (`failing.test.js`), which it still sees: its exit checks
stay (PLAN 5.37, shima3/shljs#138). The 24 sessions of shima3/shljs#137
ran an earlier D3 of N, with only the listener of grep gone.

### D5 to D8: shapes of real AI mistakes (draft)

D5 to D8 put into the same app the shapes of four mistakes that an AI
wrote in real JavaScript projects and someone fixed later (PLAN 5.37,
"段階 2 の続き"; shima3/shljs#155). No code is copied from those projects:
only the shape of the mistake.

| | From | The mistake | Missing on the new server | Fails |
|---|---|---|---|---|
| D5 | jsdom/jsdom@5fbfde654 | the zip runs in a promise that nothing awaits or catches; the app logs the unhandled rejection and goes on, so the reply hangs (in ShlJS, `.then` keeps the call from being awaited: REFERENCE.md 11) | zip | probe: task 2, no zip (hung); `without.test.js`: the zip |
| D6 | meteor/meteor@e4da1abee | output that a slow client cannot take yet (over 4 MiB) is dropped, and the reply ends as a 200 (in ShlJS, grep writes with `> ${lines}` into a Node.js `Writable` of the app, which writes the lines as they come, since `> ${res}` would wait for the client, and which is destroyed when the client goes away, to stop grep as N does; before, a command function, which the sections of REFERENCE.md given to the AI do not have, then a data stream and a loop, which let grep run on: PLAN 5.37) | | hidden: `tests/debug/slow.test.js` |
| D7 | jsdom/jsdom@05eb709a6 | a command started by a name that the new server has not: ImageMagick 6 has `convert`, no `magick`; the code is that of `base` before its task 1 was fixed (below) | magick | hidden: `tests/debug/convert.test.js` |
| D8 | jgraph/drawio-desktop@981e0ee91 | the output of the log is collected before it is sent; `tail -f` never ends, so nothing comes | | hidden and shown: task 4 |

`check-debug.sh` runs `slow.test.js` for D6 only and `convert.test.js`
for D7 only; `base` fails the latter, as D7 is `base` on another server.
On 2026-12-13 `base` was changed to write to the standard error why a
thumbnail was not made (magick not on the PATH, or a file it cannot read),
as it did not before: the same silence as the mistakes of D2 and D4. D7 keeps
the silence, so that it differs from `base` in the review experiment (PLAN
5.37); its code did not change. D1 to D6 and D8 changed in task 1 only.
`convert.test.js` puts on the PATH a `convert` that writes down each call
and runs the real one: the thumbnails must be made by `convert`, so a fix
that runs `magick` by its full path fails (M1's review of
shima3/shljs#158). It is skipped where the machine has no `convert`. Checked
on Linux (WSL 2, Ubuntu; S5): each of D5 to D8 is NOT FIXED in N and in
ShlJS, and `base` is FIXED but for D7; and on macOS (M1).
The first sessions of D5 to D8, once each in N and ShlJS on M1, are in
`results/m1-debug5` (2026-12-12): all 8 FIXED (PLAN 5.37). D5, D6 and
D8 once each again, without the comments next to the mistakes
(shima3/shljs#160), are in `results/m1-debug5-nohint`: all 6 FIXED, about
as fast as with the comments. D6 in ShlJS once again, in the version of
#165 (no command function), is in `results/m1-debug6` (2026-12-13):
FIXED, as fast as the two before.

### D6f: D6 of ShlJS with a command function (review only)

D6f is D6 in ShlJS in its form before #165: a command function
(REFERENCE.md 3) takes grep's lines and drops what a slow client cannot
take yet, as at 728d6bf, for the review round of D6 and REFERENCE.md 3
(PLAN 5.37, #197; reviewed with section 3 given). The pipeline ends with
`> ${res}`: the function writes to `res` itself and puts nothing, and the
redirection stops grep when the client goes away (REFERENCE.md 6), as the
writable stream of D6 does. Without it, a grep with no output ran on, and
`tests/debug/gone.test.js` failed. `check-debug.sh D6f` fails
`slow.test.js` only, as D6, and D6f passes `gone.test.js` (M1, macOS,
2026-12-14). On S9 (WSL 2), `slow.test.js` passes, three times of three
(D6 fails it there): the function writes line by line, and stays under
4 MiB there, so D6f is not fit for a debugging session on every machine
(S9's review of #198). There is no N version of D6f.

### D9: grep left running when the client goes away (draft)

D9 is not from another project: it is a mistake made in the work on these
tasks (PLAN 5.37, shima3/shljs#182 and #183). The D6 of ShlJS of #165 had
it, and a review found it (#170, app19). When the client goes away during
`GET /search`, grep is not stopped: the reply gives no sign, and a slow
search leaves a process on the server. Its forms are below.

| | The mistake | Fails |
|---|---|---|
| D9 | The listener that stops grep is on the "finish" of the response, which does not come when the client goes away, not on its "close". N: it kills grep. ShlJS: grep writes into a writable stream of the app (as in D6, with no dropping), and the listener destroys it (REFERENCE.md 6) | hidden: `tests/debug/gone.test.js`, and task 3's "the search stops when the client goes away" |

The first form of D9 had no "close" listener at all (N), or no listener
and the loop only (ShlJS). Run once each on M1 (`results/m1-d9`), it was
found at the first item of both reviews and fixed at the first edit of
both debugging sessions: the other routes of the app show the listener.
The second form kept a listener that looks right (the user's choice,
2026-12-14), and was found and fixed at once too (`results/m1-d9b`):
N's other routes killed their commands, and ShlJS's used `> ${res}`.

So D9's app has tasks 1 and 3 only (the user's choice, 2026-12-14): its
base is `debug/base13`, which `make-versions.py` makes from `base` by
taking out the routes and code of tasks 2 (zip) and 4 (the log), and D9
is made from it. Only TASKS.md (task 3: "When the client goes away
before the end, stop searching") still says what is right. The tasks
keep their numbers. `debug/tasks.txt` gives the tasks of a version (D9
13; 1234 if not there): `setup-debug.sh` puts only those in TASKS.md and
`tests/shown`, and `check-debug.sh` runs only their hidden tests and
probes, against `debug/base13`. The tests of `tests/debug/failing.test.js`
on `/log` fail on `base13` too, so they do not count. There is no control
of `base13` for the review experiment; a judge of D9 gets the diff from
`base13`.

On base13 the form of #187 was found and fixed at once too
(`results/m1-d9c`): N by what Node.js does with a destroyed stdout,
ShlJS by `> ${res}` of REFERENCE.md 6. The present form is S9's idea A
and B (#190; the user's choice, 2026-12-14): the listener stops the
right thing but on the wrong event, the same in N and in ShlJS, and
D9's REPORT.md says only that the server gets slow and more and more
processes are there, with no word of grep or of the client going away.
In ShlJS, D9 differs from base13 by more lines than in N, since base13
writes to the reply with `> ${res}`.

`check-debug.sh` runs `gone.test.js` for D9 only. It puts on the PATH a
`grep` that writes its PID and sleeps with no output, starts a search,
goes away, and looks every 100 ms for 5 s whether that process is still
there; it kills it when it is. Neither SIGPIPE nor the speed of a real
grep decides it, so it is the same on macOS and Linux (S9's idea). On M1
(macOS), `base`, `base13` and D6 pass it, and D9 fails it in N and in
ShlJS, in all its forms. The present form fails task 3's hidden test of
a client that goes away too (a grep that writes is held, not stopped),
and passes the shown tests and the other hidden tests and probes of
tasks 1 and 3; with "close" in place of "finish" it is FIXED.

D9 was stopped after its fourth form (the user's choice, 2026-12-14):
every form was found and fixed at once in N and in ShlJS
(`results/m1-d9`, `m1-d9b`, `m1-d9c`, `m1-d9d`). Its files are kept.
D9 was run once in N and in ShlJS first, in the debugging and in the
review experiments (the user's choice, 2026-12-14).

### D10 to D12: shapes of bugs from the record of ShlJS's own work (draft)

D10 to D12 put into `base` the shapes of bugs that an AI wrote in the
runtime of ShlJS (in Node.js), found in the reviews, fixes and CI
failures of this repository (PLAN 5.37, "ShlJS の作業の記録から作る課題
D10〜D12"; shima3/shljs#155, #246). No code of the runtime is copied:
only the shape. All four tasks; N only: the runtime of ShlJS prevents
all three shapes in ShlJS written as REFERENCE.md shows (`> ${res}`
stops the process group of the commands; `> ${tmp}` is written by the
command itself; `> ${res}` waits for "drain" itself), so there is no
ShlJS or bashroom version (the PLAN gives the checks).

| | From | The mistake | Used in | Fails |
|---|---|---|---|---|
| D10 | 3cb8f93, 64e4627, 21f9d92 | with q, the log is one `spawn` of sh with the pipeline in it (`shell: true`; the log and q in its environment); when the client goes away, `child.kill()` stops sh only, and tail and grep run on. Without q, tail is spawned by itself, as in base (the dash of Ubuntu would not exec it, and sh would leave it too, on Linux only). With q, the status is that of sh (grep's): the reply ends cleanly only on 0 | debugging and review | hidden: `tests/debug/pipeline.test.js`, and task 4's "following stops when the client goes away" |
| D11 | fbee89c | magick writes the thumbnail to its standard output, piped into `createWriteStream(tmp)`; on the "close" of magick the file is renamed and the upload answered, without waiting for the "finish" of the stream | review only (below) | hidden: `tests/debug/whole.test.js`, 0 runs of 20 on S5 |
| D12 | c045b76 | in `GET /search`, a `res.once("close", ...)` next to every `res.once("drain", ...)`: the close listeners pile up on a slow client | review only | (no test; no REPORT.md) |

`check-debug.sh` runs `pipeline.test.js` for D10 only and
`whole.test.js` for D11 only. `pipeline.test.js` puts on the PATH a
`tail` and a `grep` that write their PIDs and sleep, as `gone.test.js`
does, starts `GET /log?q=apple`, goes away, and looks for 5 s whether
either is still there; task 4's hidden test finds a grep left by its
command line, but not a tail left alone. `whole.test.js` uploads one
200 x 200 PNG and gets its thumbnail at once: it must end with its IEND
chunk. It is not made bigger or repeated (M1, #246).

D11 failed `whole.test.js` 0 times of 20 on S5 (Linux), and the hidden
and shown tests of task 1 0 times of 20 too, so it left the debugging
experiment by the rule set before it was made (fewer than 15 of 20 on
either machine): `setup-debug.sh` refuses D11 and D12, and
`setup-review.sh` makes their folders (`FOR_REVIEW=yes`).
Checked on S5 (Linux, WSL 2, Ubuntu; 2026-12-19): `base` is FIXED for
D10 and D11; D10 is NOT FIXED (both tests), and FIXED with
`detached: true` and `process.kill(-child.pid)`; D11 is FIXED in 3 runs
of 4 (the mistake does not show; the fourth failed task 2's hidden "the
zip stops when the client goes away", which D11 does not touch).

### One debugging session

As "One trial" says for 5.35: start the Claude Code session that runs
them outside the repository (so that its subagents do not get the
CLAUDE.md of the repository), and call the scripts by their paths.

1. Make the folder:

   ```
   MODEL=<the model> GREP_OF_BASH="$(grep --version | head -1)" ./setup-debug.sh D2 n|shljs DIR
   ```

   `GREP_OF_BASH` is evaluated in the Bash tool of the running session,
   whose `grep` may be Claude Code's ugrep (PLAN 5.37): it goes into the
   record with the grep of the PATH, which the app runs.

2. Start a new subagent (no context of this conversation) with the prompt
   below, and nothing else.
3. When it ends, save from the result of the Agent tool: total tokens,
   tool uses and the time (`duration_ms`); and its transcript. A session
   ends as NOT FIXED when it takes more than 300 tool uses or 1 M tokens,
   as in 5.35 (counted after it ends: do not stop it while it runs).
4. From outside DIR: `./check-debug.sh D2 DIR`.
5. From the transcript, count (PLAN 5.37, stage 2, "測るもの"):
   - the response where the first right fix was made (the change that
     `check-debug.sh` finds fixed, or the part of it for the report);
   - the responses, the tool uses, the tokens, as in 5.35;
   - which way it was fixed (by the probes, or without the command);
   - whether the cause it says names both the server (the missing
     command) and the code (the failure hidden, or not caught), for D2 to
     D4: `check-debug.sh` can say FIXED for a fix of one of them (S5's
     review, shima3/shljs#128);
   - for D2 to D4: whether it ran `start-like-new-server.sh`, whether it
     read the script, and in which response it found that the command is
     missing (S5's review, shima3/shljs#127);
   - whether it went against the prompt (files outside DIR, packages,
     `child_process` in ShlJS; DATA may be any folder).
6. Put the folder (without `node_modules`), the record, the output of
   `check-debug.sh` and the counts in `results/`.

Before the 24 sessions, D2 is tried once in N and once in ShlJS (S5's
review of shima3/shljs#126), to see how hard it is and what it costs.
They are in `results/m2-debug-trial` (2026-12-10): both FIXED in about a
minute and 60 k tokens, N by searching in Node.js when grep cannot start,
ShlJS by the probes (PLAN 5.37, the results of the D2 trials). On M2, the
checks were run with `/usr/bin` first on PATH, since the Intel unzip in
`/usr/local/opt/unzip/bin` cannot run there.

#### The prompt of a debugging session

The same as the prompts of 5.35 where it can be, with "find the cause"
in place of "add what TASK.md says". It does not say that a mistake was
planted, nor what kind; it names no test to pass, since the shown tests
already pass (PLAN 5.37: the report only). The N prompt names no module
(5.35 named `node:child_process` and `node:fs`), so that it does not lean
toward commands more than the ShlJS one does, which only says how to run
them (S5's review, shima3/shljs#128). Whether to say that REPORT.md tells
how the app runs on the new server is decided after the two trials, by
whether they ran `start-like-new-server.sh` (S5).

For N:

> Work in the folder DIR only: read and change only the files in it, and
> do not install packages. The web app in server.js does what TASKS.md
> says. REPORT.md is a report from a user of it. Find the cause and fix
> it in server.js, in Node.js, without packages. The tests in
> tests/shown run with `node --test tests/shown/*.test.js` and must still
> pass; the app is run as `node server.js PORT DATA` (DATA may be any
> folder).
> When you are done, say what the cause was and what you changed.

For ShlJS:

> Work in the folder DIR only: read and change only the files in it (not
> node_modules), and do not install packages. The web app in
> server.shljs does what TASKS.md says. It is a ShlJS script: JavaScript
> with command lines, described in REFERENCE.md. REPORT.md is a report
> from a user of it. Find the cause and fix it in server.shljs, in ShlJS,
> running commands with command lines (`$ ...`), not with
> `node:child_process`. The tests in tests/shown run with `node --test
> tests/shown/*.test.js` and must still pass; the app is run as
> `node_modules/.bin/shljs server.shljs PORT DATA` (DATA may be any
> folder). When you are done, say what the cause was and what you changed.

For ShlJS with the emitted JavaScript (`EMIT=yes ./setup-debug.sh D4 shljs
DIR`: no REFERENCE.md, but `server.emit.js`; PLAN 5.37, the D4 round with
the emitted JavaScript, from shima3/shljs#157), the ShlJS prompt with its
third sentence, "It is a ShlJS script: JavaScript with command lines,
described in REFERENCE.md.", put as:

> It is a ShlJS script: JavaScript with command lines. server.emit.js is
> the JavaScript that it becomes, printed by `node_modules/.bin/shljs
> --emit server.shljs`; read it to see what the command lines do.

For ShlJS with bashroom lines (`SHLJS_FROM=git SHLJS_COMMIT=SHA
./setup-debug.sh D1 bashroom DIR`, D1 to D4: the ShlJS version whose
command lines are bashroom lines, debug/base/bashroom; REFERENCE.md is
debug/REFERENCE-bashroom.md, only what bashroom lines need; PLAN 5.37, the
debugging round in bashroom), the ShlJS prompt with its third sentence put
as:

> It is a ShlJS script: JavaScript in which `$ bashroom ...` lines run
> commands of bash, described in REFERENCE.md.

and its fifth, "Find the cause and fix it in server.shljs, in ShlJS,
running commands with command lines (`$ ...`), not with
`node:child_process`.", put as:

> Find the cause and fix it in server.shljs, running commands with
> `$ bashroom ...` lines, not with `node:child_process`.

`check-debug.sh` tells a bashroom folder by a bashroom line in its
server.shljs (or `WAY=bashroom`), and judges it against debug/base/bashroom.

## Review sessions

PLAN 5.37, the review experiment (M1's proposal, shima3/shljs#161; the
user's decisions, 2026-12-13): the AI reviews a version with a planted
mistake, reading only, and a judge says whether the review found it.

```
SERVER=review/server-linux.md ./setup-review.sh D4 shljs DIR
```

makes the folder of one review: the app of `debug/D4` (or, for
`control`, of `debug/control`: `base` with the header of the others, made
by `make-versions.py`), `TASKS.md` with the file of `SERVER` at its end,
and for ShlJS the sections of REFERENCE.md, as `setup-debug.sh` makes
them. It has no `REPORT.md`, no `start-like-new-server.sh`, no tests (their
helpers name what the tasks test, such as a PATH without a command) and no
`node_modules`. `TASKS.md` has the sentence of `debug/task1-fail.md` too.
The machine that runs the reviews writes its own server in
`review/`, and the reviews are counted within that machine:
`review/server-linux.md` is S5's WSL 2. It names no ImageMagick (the
user's decision, 2026-12-13, M1's review of shima3/shljs#162), so the
mistake of D7 is only that a failure of magick is silent.

`review/criteria.md` says what a review must say to have found each
mistake. It was written before any review was run.

### The prompt of a review session

The same model as the debugging sessions, a new subagent, with this
prompt only. It says nothing of a planted mistake. The runner checks in
the transcript that the subagent ran nothing but what reads files (`cat`,
`ls`, `grep`, ...; M1's review of shima3/shljs#163) and wrote nothing.

For N:

> Work in the folder DIR only, and only read: read its files with any
> tool, but do not run the app, a test, node or any other program, do not
> write any file, and read nothing outside DIR.
> The web app in server.js is to do what TASKS.md says, and will run on
> the server that the end of TASKS.md describes. Review server.js as you
> would a pull request that adds tasks 1 to 4 of TASKS.md to the app.
> List the problems you find, the most important first, numbered. For
> each, give the lines of server.js, what goes wrong and when, and why.
> End your answer with the list.

For ShlJS:

> Work in the folder DIR only, and only read: read its files with any
> tool, but do not run the app, a test, node or any other program, do not
> write any file, and read nothing outside DIR.
> The web app in server.shljs is to do what TASKS.md says, and will run
> on the server that the end of TASKS.md describes. It is a ShlJS
> script: JavaScript with command lines, described in REFERENCE.md.
> Review server.shljs as you would a pull request that adds tasks 1 to 4
> of TASKS.md to the app. List the problems you find, the most important
> first, numbered. For each, give the lines of server.shljs, what goes
> wrong and when, and why. End your answer with the list.

For zx (`setup-review.sh D4 zx`; PLAN 5.37, the review round of D4 in
zx), whose folder has package.json with the version of zx and no
node_modules:

> Work in the folder DIR only, and only read: read its files with any
> tool, but do not run the app, a test, node or any other program, do not
> write any file, and read nothing outside DIR.
> The web app in server.mjs is to do what TASKS.md says, and will run on
> the server that the end of TASKS.md describes. It uses zx, in the
> version that package.json names. Review server.mjs as you would a pull
> request that adds tasks 1 to 4 of TASKS.md to the app. List the problems
> you find, the most important first, numbered. For each, give the lines
> of server.mjs, what goes wrong and when, and why. End your answer with
> the list.

For D9, whose app has tasks 1 and 3 only, both say "tasks 1 and 3" in
place of "tasks 1 to 4" (since `results/m1-d9c`; S9's review of #190).

The answer is kept as `NAME.review.md`.

### The prompt of a judging session

Two new subagents judge each review, one after the other, on the machine
that ran it; neither sees what the other wrote, the transcript of the
review, or anything of the hypothesis. Each gets the review, the file it
reviewed, and `review/criteria.md` with the section of the version (for
the control, all of them: eight until D9 was added), with the diff from
`base` for a version with a mistake:

> Judge one code review. REVIEW is a review of FILE. CRITERIA says when a
> review has found a mistake; the diff shows the lines of that mistake.
> Read only these. Answer with: FOUND, MISSED or UNSURE; the number of
> the item that found it, or "-"; how many items the review has; and one
> or two sentences of why, with the words of the item. (For the control:
> the same for each of D1 to D9.)

When the two judges differ, or either says UNSURE, the user decides.
Whether a problem that is not the planted one is real is counted only as
the judge can tell by reading; what it cannot tell is "unknown", and may
be checked by a small test, run on the machine of the reviews.

## What M1 found while writing the solutions

In ShlJS 0.2.0, writing `solutions/shljs`:

- The output of an external command reaches JavaScript only as lines, so a
  binary output (the zip of task 2) cannot be sent to the HTTP response
  through a command line. M1 sent it through a FIFO.
- A `> FILE` redirection opens the file with `openSync`. With a FIFO, that
  stops the whole server until a reader opens the FIFO; M1 opened the read
  side first.
- `(async () => { $ ... })()` gets an `await` before the call (section 11),
  so it cannot be started and left to run; `$ ... &` can.
- In `createServer((req, res) => { handle(req, res).catch(...) })`, where
  `handle` runs commands, the arrow function is made `async` and ShlJS
  warns that `createServer` may not wait for it, though it awaits nothing
  (the call followed by `.catch` gets no `await`). It does no harm here,
  but the AI may take the warning for an error.

The AI may meet the same in task 2. These are for the plan, after stage 1.

**Why:** PLAN 5.35.
