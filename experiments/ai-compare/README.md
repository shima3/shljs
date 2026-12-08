# Comparing ShlJS and Node.js when an AI writes the code

The experiment of docs/PLAN-ja.md 5.35, stage 1: an AI adds three file
features (tasks 1 to 3) to a small web app, once in Node.js (N:
`child_process` and `fs`) and once in ShlJS, and we measure what it costs
and how many bugs are left. This folder is not in the npm package (it is
not in `files` of package.json), and CI does not run it.

It runs on macOS or Linux with Node.js 22.15 or later, ImageMagick 7
(`magick`), `zip`, `unzip` and `grep`.

## What is here

- `skeleton/server.js`: the app before task 1, the same for N and ShlJS
  (for ShlJS it is copied as `server.shljs`). A page, `POST /files?name=`,
  `GET /files`, `GET /files/NAME`. `node server.js PORT DATA`.
- `tasks/task1.md` to `task3.md`: what the AI is given.
  1. thumbnails with ImageMagick;
  2. a zip of files, sent while `zip` makes it, stopped when the client
     goes away;
  3. a search with `grep`, sent while it runs, stopped when the client
     goes away.
- `tests/lib.js`: what the tests use. It starts the app in
  `AI_COMPARE_APP` (or the folder above `tests/`) with a new data folder.
- `tests/shown/`: the tests the AI is given (10).
- `tests/hidden/`: the tests it is not given (22): names with blanks and a
  leading `-`, an animated GIF, a broken image, a name with `*`, a search
  term that looks like an option or a pattern or a shell command or has a
  line break (`grep -F` would take each line as a word; S9's review,
  shima3/shljs#98), a single file for `grep`, the client going away.
- `solutions/n/server.js` and `solutions/shljs/server.shljs`: M1's
  solutions of tasks 1 to 3, to check the tests. Both pass all 32. A copy
  of the solution with the usual mistakes (no `./` or `--` before names, no
  `[0]`, no `-H`, no stopping, a line break given to `grep`) fails 6 hidden
  tests.
- `setup-trial.sh` and `run-hidden.sh`: below.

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
   MODEL=<the model> ./setup-trial.sh n|shljs TASK DIR [PREV]
   ```

   It copies the code (from the skeleton for task 1, or from PREV, the
   folder of the trial of the task before), the shown tests of tasks 1 to
   TASK, and the task as `TASK.md`. For ShlJS, it installs @shima3/shljs
   from npm and copies its `REFERENCE.md`. It writes `DIR.record.json`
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
   ./run-hidden.sh TASK DIR
   ```

   This runs the shown and the hidden tests of tasks 1 to TASK; the time
   it takes is not the AI's.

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

Until shima3/shljs#101, the prompts said `node --test tests/shown/`.
Node.js 22 takes a folder there for a module and runs no test, so every
trial of S5's run 1 (Node.js 22.22.1) began with a failing run that did
not come from the code; `counts.md` there shows those runs in brackets
(shima3/shljs#100). Node.js 26 runs the folder. Leave such runs out when
comparing runs.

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
  mixes into the numbers (S9's review, shima3/shljs#99).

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
