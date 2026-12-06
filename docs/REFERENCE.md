# ShlJS reference

This is how ShlJS works now: the features that are made. What is planned or
not decided is in [PLAN-ja.md](PLAN-ja.md) (Japanese), the plan, which also
gives the reasons of what is here.

Each section ends with **Why:**, the sections of the plan where it was
decided, the commit whose plan has their text, and the main pull requests
(shima3/shljs#N):

```
**Why:** PLAN 3.2, 5.20 (as of 4c86a93); shima3/shljs#29.
```

`git show 4c86a93:docs/PLAN-ja.md` shows the plan as it was then, with the
options that were not chosen and the reviews. The plan goes on changing.
Adding to a section or correcting it keeps the commit, since the section
still has the text. A section that is summarized or shortened gets, in
every **Why:** line that names it, the commit just before it is
summarized, in the same pull request:
`PLAN 5.20 (as of 4c86a93), 5.21 (as of <commit>)`. The parts of the plan
that moved here keep their headings there, with a pointer, since the code
names them (`PLAN 3.5`).

## Contents

1. [Command lines](#1-command-lines)
2. [Commands](#2-commands)
3. [Command functions](#3-command-functions)
4. [Data streams](#4-data-streams)
5. [Words and expansion](#5-words-and-expansion)
6. [Redirections](#6-redirections)
7. [Between the stages of a pipeline](#7-between-the-stages-of-a-pipeline)
8. [Pipelines, lists and failures](#8-pipelines-lists-and-failures)
9. [Interruption](#9-interruption)
10. [Built-in commands](#10-built-in-commands)
11. [await](#11-await)
12. [Scripts and the interactive mode](#12-scripts-and-the-interactive-mode)

Still in [README.md](../README.md) or the plan, to be moved here next: aliases
and the order of the names of commands, the rc file and the settings of the
interactive mode, job control and the helper, Windows, the browser runtime
and its server, the editors.

## 1. Command lines

A line whose first characters after its indentation are `$ ` (a dollar and a
blank), where a statement begins, is a command line. It ends at the end of
the line; a `\` at the end of the line goes on to the next.

```js
for (const f of files) {
  $ wc -l ${f} >> counts.txt
}
```

- A `$ ` in a string, a template literal or a comment is not a command line.
- A `#` at the start of a word begins a comment, to the end of the line, as
  in bash.
- A command line can also be the body of `if (...)`, `else`, `while (...)`,
  `do` or `for (...)` without braces, on the same line or the next:
  `for (const f of files) $ rm ${f}`. It runs to the end of the line, so
  `else` and the `while` of `do` go on the next line: in
  `if (c) $ a else $ b`, `else $ b` are arguments of `a`. On the same line,
  a `$ ` followed by `(`, `.`, `=`, `/` or a backquote stays JavaScript
  (`if (c) $ (x);`); write such a command line on the next line. There,
  `>$` cannot declare a name: declare it before
  (`let n; if (c) $ grep -c x f >$ [n]`).
- Anywhere else, a `$ ` after other code on the line is an error: a command
  line begins its own line.

**Why:** PLAN 3.1, 5.1, 5.13 (as of 4c86a93).

## 2. Commands

A command is an external command, a built-in command (10) or a command
function (3).

- A bare first word (`ls`) names a built-in command, an alias, a command
  function in scope, or an external command, in the order given in
  README.md.
- A first word `${expression}` is decided by its value: a command function
  is called; a string runs the external command of that name; any other
  value is an error.
- A quoted first word (`'ls'`) is always an external command.

**Why:** PLAN 3.2, 5.20, 5.21, 5.22 (as of 4c86a93).

## 3. Command functions

```js
function$ upper(args, input, output) {
  for (const x of input) output.put(x.toUpperCase());
}
$ ls | upper
```

- `function$ name(args, input, output) { ... }` defines one. `function$` and
  the name are on the same line. The three parameters can have any names;
  only their places count: the arguments of the command (an array), the
  input (an iterable) and the output (a data stream, 4).
- A command line calls it by its name (`upper`), or by `${upper}`. The name
  works where the function is in scope, and for the names imported with
  `import command`.
- In its body, `for (... of ...)` becomes `for await`, so it reads the input
  as it comes.
- What it returns is its exit status: `undefined` is 0, and an integer is
  itself. A non-zero status is a failure (8). Any other value is an error.
- An exception that it throws goes on as it is.
- Without redirections, it reads the lines of the standard input and writes
  each value it puts, as a string with a newline, to the standard output. In
  a pipeline, it is joined to the stages next to it (7).
- It has no standard error: `console.error` writes to that of ShlJS.
- A command function exported from a `.shljs` file is one where it is
  imported too. A function of a plain JavaScript module becomes one with
  `command` from `"shljs"`; write it as an `async function` that reads its
  input with `for await`, since ShlJS does not transpile it:

```js
// lower.js
export async function lower(args, input, output) {
  for await (const x of input) output.put(x.toLowerCase());
}

// script.shljs
import { command } from "shljs";
import command { lower } from "./lower.js";
command(lower);
$ echo ABC | lower
```

`command function name(...)`, the way of writing it before 2026-12-05, is an
error that suggests `function$`.

**Why:** PLAN 3.3, 5.5, 5.20 (as of 4c86a93); shima3/shljs#29, #30.

## 4. Data streams

A data stream is a queue that can be iterated, without a limit on its size.

```js
import { DataStream } from "shljs";
const d = new DataStream();
d.put("a");
d.close();
for await (const x of d) console.log(x);
```

- `put(value)` adds a value; `close()` closes it, after which nothing can be
  added. `close(error)` makes the reader throw the error after the last
  value.
- `closed` tells whether it is closed, and `stopped` whether its reader
  stopped.
- Read it with `for await`. In the body of a command function, `for ... of`
  becomes `for await` (3).
- When the reader stops first (`break`), the rest of the values are dropped,
  and `put` throws `ReaderStopped`, which ends the writing command function.
  That is not a failure (8).
- A command function that writes much can wait for the reader:
  `await output.put(x)`.

`"shljs"` also exports `ShellError` (8), `ReaderStopped`, `Interrupted`
(9), `command` (3) and `cwd` (10).

**Why:** PLAN 3.4, 5.2, 5.5 (as of 4c86a93).

## 5. Words and expansion

- A bare word is a string. Glob is not made yet: a bare `*` or `?` is an
  error that asks to quote it.
- `${expression}`: an external command gets the value as a string, and an
  array as one argument for each element. A command function gets the value
  as it is. There is no glob and no splitting of the value.
- A template literal `` `a${x}b` `` is one word, the joined string. A bare
  word joined with `${...}` (`a${x}b`) is an error that asks for one.
- `'...'` and `"..."` are quotes; `${...}` in `"..."` is not expanded. In
  `"..."`, `\` works only before `"`, `\`, `$`, `` ` `` and a newline, as in
  bash, and stays before other characters (`printf "%s\n"`). Outside quotes,
  `\` puts the next character into the word as it is.
- Environment variables: the global name `env` is `process.env`.
  `${env.HOME}` reads one; `env.NAME = "x"`, like `$ export NAME=x`, passes
  it to the commands run later. A name `env` that the script declares hides
  it. `$NAME` is not expanded: `$ echo $HOME` prints `$HOME`.
- `NAME=value` before a command gives it an environment variable for that
  command only, as in bash: `$ LANG=C sort f`, `$ TZ=${tz} date`. It works
  for external commands, and is an error before a command function.
- ShlJS does not set `SHELL`: the commands get the value that ShlJS got.
  `SHELL` names the login shell, and programs run `$SHELL -c "..."` with
  the syntax of sh, which ShlJS does not take.

**Why:** PLAN 3.5, 5.1, 5.4, 5.12 (as of 4c86a93); the value `undefined` is open (PLAN 6).

## 6. Redirections

The same for external commands and command functions:

| Written | Value | Meaning |
|---|---|---|
| `< file`, `> file`, `>> file` | | input from a file, output to it, added to it |
| `< ${e}`, `> ${e}`, `>> ${e}` | a string | the same, with the value as the file name |
| `< ${e}` | an iterable, not a string | each element is a line of input |
| `> ${e}` | a data stream | output into it; it is not closed at the end |
| `> ${e}` | anything else | an error |
| `>> ${e}` | a data stream | an error |
| `<$ name` | an iterable, not a string | as `< ${name}` |
| `<$ name` | a string | an error |
| `>$ name` | | a new data stream in the variable, as output, closed when the pipeline ends |
| `>$ [pattern]` | | the output put into names, as JavaScript destructures an iterable |
| `2> file`, `2>&1` | | the standard error; external commands only |

- `>$ name` assigns to the variable if a scope that the line sees declares
  it, and else declares it with `let` in the block of the line. A `const` is
  an error.
- `>$HOME`, without a blank after `>$`, is an error. For a file named by an
  environment variable, write `` > `${env.HOME}/x` ``.
- A line with `>$` waits for its commands to end, as other command lines
  do, unless it ends in `&`; a failure is thrown at the line, and the stream
  holds all the lines. To read the lines while the command runs (an output
  that does not end, or one too large to keep), write
  `$ tail -f log >$ s &` and read `s`; `wait` gets its failure.
- `>$ [pattern]`:

```js
$ grep -c TODO ${f} >$ [n]               // like n=$(grep -c TODO f) of bash
$ ls >$ [...names]                       // all the lines
$ git pull >$ [first, ...]               // the first line; the rest read and dropped
```

  Unlike `$(...)` of bash, a pattern without `...` takes only as many values
  as it has places: when the command writes one more, it is stopped (as
  `head` stops it), and that is not a failure. Write `...` to let it run to
  the end. The names are set before the rest of the line runs
  (`$ grep -c x f >$ [n] && echo ${n}`); a pipeline that does not run
  (after `&&` or `||`) sets nothing.

**Why:** PLAN 3.6, 5.2, 5.11 (as of 4c86a93).

## 7. Between the stages of a pipeline

| From → to | What happens |
|---|---|
| a value → an external command | a string as it is, anything else as a string, with a newline after it |
| an external command → a value | split into lines, without the newline at their ends |
| a command function → a command function | nothing: the values go as they are |
| an external command → an external command | joined directly (an OS pipe with the helper, 12) |

Binary data goes only through files and between external commands.

**Why:** PLAN 3.7, 5.3, 5.15 (as of 4c86a93).

## 8. Pipelines, lists and failures

- `|`, `&&`, `||`, `;` and `&` at the end work.
- A failure throws a `ShellError`. It has `status` (a number), `signal`, and
  for a pipeline, `statuses`, those of all the stages.
- A pipeline fails when any of its stages fails, as with pipefail of bash:
  `$ sh -c "exit 2" | cat` throws a `ShellError` with `status` 2 and
  `statuses` `[2, 0]`.
- A stage stopped by SIGPIPE, or a command function whose reader stopped
  (4), is not a failure: `$ yes | head -1`.
- `||` and `&&` catch a `ShellError` only. Any other exception goes on.
- The failure of a command run with `&` is got by `wait`. If nothing waits
  for it, it is written to the standard error, and does not change the exit
  status of the script.

**Why:** PLAN 3.8, 5.3, 5.4 (as of 4c86a93).

## 9. Interruption

- Ctrl-C stops the external commands that run.
- A command function cannot be stopped from outside (Node.js does not stop
  running JavaScript): it throws `Interrupted` when it reads its input or
  puts a value after Ctrl-C.
- On Windows, there are no signals, and what Ctrl-C does there is not
  decided yet (PLAN 6).

**Why:** PLAN 3.9, 5.4, 6 (as of 4c86a93).

## 10. Built-in commands

`cd`, `export`, `exit`, `wait`, `jobs`, `fg`, `bg`, `alias`, `unalias`,
`builtin` and `env`.

- `jobs` and `alias` without definitions can be in a pipeline and take
  redirections (`$ alias | grep ll`, `$ jobs > jobs.txt`); the others change
  the shell, and cannot, but for `cd`.
- `cd` sets `PWD` and `OLDPWD`, as in bash (not on Windows).
- The commands of a pipeline of two or more, and a list with `&`, have a
  working directory of their own, as a subshell of bash: `cd` there changes
  only theirs (`$ cd sub | ls` does not change where ShlJS is), and the
  external commands and the files of redirections there are found from it,
  also in the command functions they run. JavaScript's `fs` and
  `process.cwd()` are not; `cwd()` from `"shljs"` tells it.
- `env [-i] [-u NAME] [-C DIR] [NAME=value]... [command [args]...]` runs a
  command, also a command function or `cd`, with those changes, on Windows
  too. To run some commands in a directory and come back, as
  `(cd sub && make)` of bash, put them in a command function and run
  `$ env -C sub build`. `env` alone shows the environment. The built-in
  `env` is not the JavaScript name `env` (5); `${"env"}` runs the external
  `env`.
- `builtin NAME args` runs the built-in command even where a command
  function has its name.
- `alias` and `unalias`: README.md, for now.

**Why:** PLAN 3.10, 5.4, 5.18, 5.21 (as of 4c86a93).

## 11. await

- A function that has a command line, and a command function, become
  `async`. Their calls in the same file get `await`.
- Calls of methods (`obj.m()`) and of functions from other files do not:
  write `await`.
- A function that runs commands and is given as a value (to `forEach` or
  `setTimeout`) is not waited for, and ShlJS warns about it: use
  `for ... of` instead.

**Why:** PLAN 3.11, 5.5 (as of 4c86a93).

## 12. Scripts and the interactive mode

```
shljs script.shljs [ARG ...]   # run a script
shljs --emit script.shljs      # print the JavaScript it becomes
shljs                          # the interactive mode, in JavaScript
shljs --sh                     # the interactive mode, in the shell
shljs --norc                   # the interactive mode, without the rc file
shljs --version                # print "shljs 0.1.0", the version of package.json
```

- It needs Node.js 22.15 or later.
- In the interactive mode, a line of `$` alone switches between JavaScript
  (prompt `> `, where a command line begins with `$ `) and the shell
  (prompt `$ `, where it needs none).
- `let` and the other declarations of an input stay for the later inputs.
  An input that is not a whole statement is read on.
- On macOS, the helper of job control also joins the external commands of a
  pipeline by OS pipes, in scripts too.
- The rc file, the settings (`shljs.prompt` and others) and job control:
  README.md, for now.

**Why:** PLAN 3.12, 5.6, 5.7, 5.15, 5.17, 5.20 (as of 4c86a93).
