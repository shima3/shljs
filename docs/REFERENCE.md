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
13. [The names of commands, and aliases](#13-the-names-of-commands-and-aliases)
14. [The rc file and the settings](#14-the-rc-file-and-the-settings)
15. [Job control and the helper](#15-job-control-and-the-helper)
16. [Windows](#16-windows)
17. [The browser runtime and its server](#17-the-browser-runtime-and-its-server)
18. [Editors](#18-editors)
19. [Benchmarks](#19-benchmarks)
20. [Glob](#20-glob)
21. [Test coverage](#21-test-coverage)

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
  function in scope, or an external command, in the order of 13.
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
  as it comes. So does that of the function of `bashroom cmd |$ f` (10),
  whose input is chunks of bytes, not lines.
- What it returns is its exit status: `undefined` is 0, and an integer is
  itself. A non-zero status is a failure (8). Any other value is an error.
- An exception that it throws goes on as it is.
- Without redirections, it reads the lines of the standard input and writes
  each value it puts, as a string with a newline, to the standard output. In
  a pipeline, it is joined to the stages next to it (7).
- It has no standard error: `console.error` writes to that of ShlJS.
- A `.shljs` file exports one with `export function$ name(...)`,
  `export default function$ name(...)` (with a name) or `export { name }`,
  and it is one where it is imported too (`import command`). A function of a plain JavaScript module becomes one with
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

`function$ name(...) { ... }` is an expression too where JavaScript reads an
expression, as `function` is: it gives a command function and declares no
name outside it (the name is seen only in its body, where it is an external
command). Call it by the variable it is in, with `${...}`, or with an alias.
`$ up` where `up` is a variable that holds one runs an external command
`up`, with a warning that says to write `${up}`; in the interactive mode
too, for a variable of an earlier input:

```js
const up = function$ up(args, input, output) {
  for (const x of input) output.put(x.toUpperCase());
};
$ ls | ${up}
const tag = (t) => function$ tagged(args, input, output) {
  for (const x of input) output.put(`${t}${x}`);
};
$ ls | ${tag("> ")}
```

It cannot stand in a `${...}` of a command line (put it in a variable
first), nor as a method of an object or a class: write `{ up: function$
up(...) { ... } }` or the field `up = function$ up(...) { ... };` there.

`$ (args, input, output) => { ... }` is a command function too, as an arrow
function: `$`, a blank, the parameters, and a body in braces, as
`async (...) => { ... }` is written. It gets
the name of the variable, property or field it is given to, as JavaScript
names an arrow function, and is called as a `function$` expression is
(`${up}`, an alias):

```js
const up = $ (args, input, output) => {
  for (const x of input) output.put(x.toUpperCase());
};
$ ls | ${up}
```

`$ (a) => { ... }` is a syntax error in JavaScript, so no JavaScript changes
meaning; `$(x)` and `$ (x)` without `=>` call a function named `$`, as
before. At the start of a line it is not a command line, which cannot begin
with `(`. A body without braces, `async $ (...) =>`, `$(...) =>` without a
blank and one in a `${...}` of a command line are errors.

`command function name(...)`, the way of writing it before 2026-12-05, is an
error that suggests `function$`.

**Why:** PLAN 3.3, 5.5, 5.20 (as of 4c86a93), 5.23, 5.31, 5.32;
shima3/shljs#29, #30, #86, #87.

## 4. Data streams

A data stream is a queue of values that can be iterated, without a limit
on its size. It is not a stream of bytes, and not a stream of Node.js:
the output of an external command comes into it as lines of text (7). To
send bytes to a Node.js stream, such as an HTTP response, write `> ${res}`
(6).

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
  becomes `for await` (3); at the top level and in a function written
  `async`, `for ... of` reads it too (11).
- When the reader stops first (`break`), the rest of the values are dropped,
  and `put` throws `ReaderStopped`, which ends the writing command function.
  That is not a failure (8).
- A command function that writes much can wait for the reader:
  `await output.put(x)`.

`"shljs"` also exports `ShellError` (8), `ReaderStopped`, `Interrupted`
(9), `command` (3), `cwd` (10) and `version`, the version of the ShlJS
that runs the script, as `shljs --version` prints it (12):

```js
import { version } from "shljs";
// The major and minor only: a version such as 0.4.0-beta.1 has more.
const [major, minor] = version.split(".").map(Number);
if (major === 0 && minor < 4) throw new Error("ShlJS >= 0.4 is required");
```

It is not a global name, as `env` is (5).

`"shljs"` also exports `greet(mode)`, which the standard rc file (14)
calls to greet the user of the interactive mode: the version, how to switch
the modes, the mode `mode` (`"js"`, `"sh"` or `"brush"`; the line is left out
without it) and where this document is, for that version. It prints
nothing unless both the standard input and the standard output are
terminals.

`"shljs"` is not looked up in `node_modules`: the `shljs` command gives
its own runtime for it when it runs a script (12), so the import works
with the package installed as `@shima3/shljs` (npm refused the name
shljs), and needs no entry in `package.json`.

**Why:** PLAN 3.4, 5.2, 5.5 (as of 4c86a93), 5.36, 5.39, 5.40.

## 5. Words and expansion

- A bare word is a string.
- A word with `*`, `?` or a closed `[...]` outside quotes is a pattern, and
  becomes the names that match it when the line runs (glob, section 20):
  `$ ls *.txt`, `$ cat "my dir"/*.txt`. The command function named `glob`
  in the scope of the line works it out; without one, the line is an error
  that lists the imports of the three of `shljs/glob`, one a line
  (`import command { shljs as glob } from "shljs/glob";` first), and
  points to section 20 for how they differ. In the interactive mode, it
  says to add the import to the rc file, and names it (14); with `--norc`
  and no rc file of one's own, it says to start without `--norc`.
  A quoted `*` stays as it is (`'*'.txt`), and so does a `[` without its
  `]` (`$ [ -f x ]`).
- `${expression}`: an external command gets the value as a string, and an
  array as one argument for each element. A command function gets the value
  as it is. There is no glob and no splitting of the value; to expand a
  pattern in a value, call `glob` as a command: `$ glob ${pat} >$ [...names]`.
- A template literal `` `a${x}b` `` is one word, the joined string.
- A bare word joined with `${...}` or a template literal is one word too,
  as in bash: `png:${tmp}`, `--output=${f}`, `${dir}/x.txt` are the
  strings that `` `png:${tmp}` `` and the like give, for an external
  command and a command function alike. A value that is an array is an
  error there (bash would split `a${arr[@]}b`): join it yourself, or give
  it as a word of its own. A `*`, `?` or `[...]` written outside quotes
  makes the word a pattern (20); one in a value does not: `${dir}/*.txt`
  gives the `.txt` files of the directory `dir`, whatever characters its
  name has. On Windows a `\` in a value is a `/` there, as in the paths
  of `tmpdir()` and `join()`. A promise is an error too (an `await`
  forgotten). `NAME=a${x}` before a command and after `export` is a value
  joined so too.
- `~` at the start of a word, outside quotes, alone or before `/`, is the
  home directory: `$ cd ~/src`, `$ ls ~`, `> ~/log`, `$ ~/bin/tool`. It is
  the value of `HOME`, or `os.homedir()` without it, as for `cd` with no
  argument; on Windows in the form `C:/Users/...`, whether `HOME` is
  `/c/Users/...` (Git Bash) or `C:\Users\...`. It is a value joined with
  the rest of the word (as `${...}`), so `~/src/*.js` is a pattern and a
  `*` in the name of the home is not. `NAME=~/x` before a command and
  after `export` takes it too, just after `=`. Elsewhere `~` stays as it
  is: in quotes (`"~"`), after `\`, in a value, inside a word (`a~b`,
  `--prefix=~/x`, `PATH=~/a:~/b` after the `:`), and in `~user`, `~+` and
  `~-`, which are not made. In the browser runtime (17) it is an error.
  The interactive mode completes `~/` with the names in the home, and
  leaves `~` on the line.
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
  for external commands and before `bashroom cmd ...` (10), and is an
  error before a command function.
- ShlJS does not set `SHELL`: the commands get the value that ShlJS got.
  `SHELL` names the login shell, and programs run `$SHELL -c "..."` with
  the syntax of sh, which ShlJS does not take.

**Why:** PLAN 3.5, 5.1, 5.4, 5.12 (as of 4c86a93), 5.29, 5.36, 5.43; the value `undefined` is open (PLAN 6).

## 6. Redirections

The same for external commands and command functions:

| Written | Value | Meaning |
|---|---|---|
| `< file`, `> file`, `>> file` | | input from a file, output to it, added to it |
| `< ${e}`, `> ${e}`, `>> ${e}` | a string | the same, with the value as the file name |
| `< ${e}` | a Node.js readable stream (`stream.Readable`) | its bytes as they are; for a command function, its lines |
| `< ${e}` | another iterable, not a string | each element is a line of input |
| `> ${e}` | a ShlJS data stream (4) | output into it; it is not closed at the end |
| `> ${e}` | a Node.js writable stream (`stream.Writable`) | the bytes of the output as they are, below; it is not ended at the end |
| `> ${e}` | anything else | an error |
| `>> ${e}`, `2> ${e}` | a data stream or a writable stream | an error |
| `<$ name` | an iterable, not a string | as `< ${name}` |
| `<$ name` | a string | an error |
| `>$ name` | | a new data stream in the variable, as output, closed when the pipeline ends |
| `>$ [pattern]` | | the output put into names, as JavaScript destructures an iterable |
| `2> file`, `2>> file`, `2>&1` | | the standard error; external commands only |

- `> ${res}` with a writable stream, such as the `res` of
  `http.createServer`, sends the bytes of an external command as they
  are, at the pace the stream takes them (`drain`), with no change of
  text or code page (on Windows too; for text, take lines with `>$`). A
  command function writes each value as a line, as to a file. The stream
  is not ended: call `res.end()` after the line. If it closes or fails
  before the commands end (the page went away), every command of the
  pipeline is stopped (SIGTERM; on Windows they end, a little later), and
  that is not a failure: the line returns. A failure before that throws a
  `ShellError`, and the stream is not ended either:

```js
res.writeHead(200, { "content-type": "application/zip" });
try {
  $ zip -q - ${names} > ${res}
  res.end();
} catch (e) {
  res.destroy(); // the response cannot say so after its first bytes
}
```

- `< ${req}` with a readable stream, such as the `req` of
  `http.createServer`, gives its bytes to an external command as they are
  (`$ tar -xzf - -C dir < ${req}`), and its lines (UTF-8) to a command
  function.
- Files are opened before the commands start; `>` makes or empties the
  file. A FIFO given to `<` or `>` is opened then too: the commands start
  when its other end opens, and the rest of the Node.js process runs on
  meanwhile. Each FIFO that waits so takes one of the threads that
  `node:fs` uses (4 unless `UV_THREADPOOL_SIZE` says otherwise); while all
  of them wait, other file operations of Node.js wait too.
- Redirections work from left to right (`2>&1` copies where the standard
  output goes then). A second redirection of the same descriptor is an
  error. Input redirections go on the first stage of a pipeline, output
  ones on the last. `<<` and other `>&` than `2>&1` are errors.
- A file that cannot be opened throws a `ShellError` with status 1; a value
  of the wrong type throws a `TypeError`.
- Lines are read as UTF-8 (on Windows, 16), without `\n` or `\r\n` at
  their ends; a last line without a newline is a line.
- A line has one `>$` at most.
- `~` at the start of the file is the home directory (`> ~/log`, 5).
- A pattern as the file (`> out*.txt`, `< *.log`) must give one name; none
  or two or more are an error (`ambiguous redirect`, status 1).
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

**Why:** PLAN 3.6, 5.2, 5.11 (as of 4c86a93), 5.29, 5.36, 5.43.

## 7. Between the stages of a pipeline

| From → to | What happens |
|---|---|
| a value → an external command | a string as it is, anything else as a string, with a newline after it |
| an external command → a value | split into lines, without the newline at their ends |
| a command function → a command function | nothing: the values go as they are |
| an external command → an external command | joined directly: by OS pipes (the helper on macOS, FIFOs on Linux, 15), or by ShlJS passing the bytes on (Windows, 16) |

Binary data goes only through files, between external commands, and
between an external command and a Node.js stream given to `<` or `>` (6).

**Why:** PLAN 3.7, 5.3, 5.15 (as of 4c86a93), 5.36.

## 8. Pipelines, lists and failures

- `|`, `&&`, `||`, `;` and `&` at the end work.
- A failure throws a `ShellError`. It has `status` (a number), `signal`, and
  for a pipeline, `statuses`, those of all the stages.
- A pipeline fails when any of its stages fails, as with pipefail of bash:
  `$ sh -c "exit 2" | cat` throws a `ShellError` with `status` 2 and
  `statuses` `[2, 0]`.
- A stage stopped by SIGPIPE, or a command function whose reader stopped
  (4), is not a failure: `$ yes | head -1`. Nor is a command that writes
  into a data stream (`> ${d}`, `2> ${d}`) whose reader stopped while it
  ran, whatever its status: where Node.js joins it by a socket (Linux,
  macOS), it gets "Connection reset by peer" instead of SIGPIPE.
- When a stage ends, however it ends, the stages before it that still run
  and write into the pipe to it (directly, or through the stages between)
  are stopped, as if by SIGPIPE, without waiting for them to write again:
  nothing reads what they write. That is not a failure either. So
  `$ tail -n +1 -f app.log | head -1` returns after one line, and
  `$ tail -n +1 -f app.log | nosuchcmd` throws at once (127), even when
  the log does not grow. bash waits for tail there.
  - An external command gets SIGPIPE, and so do the commands it started
    and theirs (`sh -c`, `npm run`); if they have not ended 100 ms later
    (Node.js and Python ignore SIGPIPE), SIGTERM. One that ignores both
    runs until it ends by itself. On Windows, which has no signals, they
    are ended (16).
  - The commands a stage started are stopped even when they write to a
    file: `$ sh -c "make > build.log; echo done" | head -n 0` stops make,
    where bash lets it end. A command that a stage has cut off from itself
    (`setsid`, a daemon) is not stopped.
  - A command function stops when it next puts a value (4); the stages
    before it are stopped as above, so its input ends.
  - Unlike bash, a stage that writes into the pipe but would end without
    writing again, after other work, is stopped before it ends:
    `$ make-files | true`. Run it on its own line, or with `&`, to let it
    end.
  - A stage that ends by itself, with its exit status, before the signal
    stops it keeps that status, as in bash: only a stage that a signal ended
    is not a failure. So whether `$ make-files | true` fails can depend on
    which ends first.
- `||` and `&&` catch a `ShellError` only. Any other exception goes on.
- The failure of a command run with `&` is got by `wait`. If nothing waits
  for it, it is written to the standard error, and does not change the exit
  status of the script.

**Why:** PLAN 3.8, 5.3, 5.4 (as of 4c86a93), 5.38, 5.48; shima3/shljs#236.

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
`builtin`, `env`, `bashroom` and `brushroom`.

- `jobs` and `alias` without definitions can be in a pipeline and take
  redirections (`$ alias | grep ll`, `$ jobs > jobs.txt`), but cannot end
  in `&`.
- `export`, `exit`, `wait`, `fg`, `bg`, `unalias`, `alias` that defines
  and `bashroom` change the state of ShlJS, and cannot be in a pipeline, take
  redirections or end in `&`. In a pipeline or with `&`, bash runs them
  in a subshell, where they would change nothing, but ShlJS runs them in
  its own process, where they would; a redirection is refused with them
  too.
- `cd` can be in a pipeline, take redirections and end in `&`; in a
  pipeline or with `&`, it changes the working directory of its own stage
  only (below).
- `env` with a command runs that command, and can be in a pipeline, take
  redirections and end in `&` as the command can:
  `$ env -C ${dir} grep -n x -- a.txt > ${res}`. Only `env` before one of
  the built-ins that cannot (`env exit`) is an error.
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
- `cd [dir]` goes to `$HOME` without an argument. `cd -` is not made: `-`
  is taken as the name of a directory.
- `export NAME=value ...` sets `process.env`; the value is a word,
  `${expression}` (made a string) or a template literal.
- `exit [n]` writes out what was written to the standard output and error,
  and ends with `n` (0). It does not wait for the commands run with `&`.
- `wait` waits for all that run with `&` and throws the failure of the
  first of them (in the order they started); the other failures are
  written to the standard error. It takes no arguments yet.
- `alias` and `unalias`: 13. `jobs`, `fg` and `bg`: 15.
- `bashroom` alone enters a real interactive bash, with
  the terminal as it is: its line editing, history, completion, Ctrl-C,
  job control and full-screen commands are those of bash. When bash ends
  (`exit` or Ctrl-D), its working directory becomes that of ShlJS, and the
  environment variables that were set, changed or unset in it go into
  `process.env`; what `~/.bashrc` sets does not. Its functions and aliases
  come back the next time `bashroom` enters bash. Variables that were not
  exported, `set` and `shopt` options and jobs left in bash do not come
  back, and nothing does when bash ends by `exec` or a signal, or when a
  `trap ... EXIT` of your own in the room replaces that of ShlJS. The status
  that bash ends with is not a failure; only a bash that cannot start is
  (`bashroom: bash: command not found`, status 127).
  - The bash is the first `bash` in the `PATH` (macOS and Linux), or the
    `bash.exe` of Git Bash in the `PATH` (Windows; not the `bash.exe` of
    WSL).
  - `bashroom` gives bash `--rcfile` and `-i`, and the environment variables
    `SHLJS_ROOM` (a temporary folder of ShlJS) and
    `BASH_SILENCE_DEPRECATION_WARNING=1`. The rc file reads `~/.bashrc`.
  - Job control in the room is that of bash: Ctrl-C and Ctrl-Z work there
    without the helper (15) too, on macOS and Linux.
- `bashroom cmd ... |$ f` runs the bash command `cmd ...` as a child, and
  calls the function `f(input, output)` with its standard output and
  input, as `coproc` of bash:

  ```js
  $ bashroom sort -u | head -n 2 |$ (input, output) => {
    output.end("b\na\nb\n");
    for (const chunk of input) process.stdout.write(chunk);
  }
  ```

  - `|$` needs a blank after it. The first `|$ ` outside the quotes of bash
    (`'...'`, `$'...'`, `"..."`) and `\` ends the command; `||$ ` does not.
    `|$CMD` stays bash. Quotes in `$(...)` and here-documents are not
    followed: put such commands in a script or a function of bash.
  - The command is on the same line, and goes to bash as it is written:
    words, glob, `~`, `${...}` and redirections of ShlJS are not made there
    (`${x}` is a parameter of bash). Pass values in environment variables,
    by `NAME=value` of ShlJS before `bashroom`, for this command only, as
    before an external command (5): `$ Q=${q} bashroom grep -F -e "$Q" -- f
    >$ out`. The words there are those of ShlJS (`${...}`, quotes, `~`),
    and the rest of the line, from `bashroom`, is bash; quote the variable
    in bash (`"$Q"`), and the value goes as it is, a line break or a `'`
    too. `env.X = ...` passes a value to all later commands. `NAME=value`
    before `bashroom` alone (with no command) is an error.
  - `f` is a JavaScript expression: a name, or `(input, output) => { ... }`,
    whose command lines are made as usual. It ends at a `;`, at a closing
    bracket, or at the end of a line where the expression can end (after
    its `}` too). The line is waited for, as a command line (11).
  - A function written there (`(...) =>`, `x =>`, `function (...) { ... }`)
    is `async`, and `for (... of ...)` in it becomes `for await`, as in a
    command function (3). A function given by its name (`|$ f`) is not
    changed: write it `async`, with `for await`.
  - `input` is the standard output of the command, a `stream.Readable` of
    chunks (`Buffer`s, not lines as the input of a command function, 3;
    `input.setEncoding("utf8")` for strings); `output` is its standard
    input, a `stream.Writable`. Its standard error is that of ShlJS.
  - The command runs with `bash -c` (the bash of the room), in the working
    directory of ShlJS (or of the stage, 10), with `process.env`, and with
    the functions and aliases of the room if it has been entered. Nothing
    comes back from it.
  - When `f` returns, `output` is ended if it is not. If `input` is not
    read to its end, it is closed, as by `break`, so that a command that
    does not end (`yes`) ends; unless `f` left a `data` listener or a pipe
    on it (`input.on("data", ...)`, `input.pipe(...)`), which reads on:
    then the command is waited for.
  - A status other than 0 is a failure (`bashroom: exit status N`), but not
    after `input` was closed before its end, by `break` or as `f` did not
    read it: `$ bashroom exit 3 |$ () => {}` is no failure, as
    `exit 3 | true` of bash (on Linux the command may also write
    "Connection reset by peer").
    If `f` throws, the command is stopped (SIGTERM) and the error is
    thrown.
- `$ bashroom cmd ...` without `|$ ` or the redirections below runs the
  bash command with the standard input, output and error of ShlJS, and
  waits for it, as a command line does: `$ T=${tmp} bashroom rm -f "$T"`.
  The whole line, to its end, goes to bash (`#` starts a comment of bash
  there; a `// ...` of JavaScript would go to bash too). A status other
  than 0 is a failure (`bashroom: exit status N`). A `&` at the end (or
  before a comment of bash) is an error, as the line could not wait:
  write `>$ x &` to run it while the script goes on. In a comment of bash
  (a `#` that begins a word, outside quotes), `|$ `, `<$ `, `>$ `, `2>$ `
  and quotes are not looked at, in all forms of `bashroom`.
- `bashroom cmd ... <$ x >$ y 2>$ z` joins the standard input, output and
  error of the bash command to variables, each one at most, at the end of
  the line only (after the first `<$ `, `>$ ` or `2>$ ` outside the quotes
  of bash; `<<$ `, `>>$ ` and `a2>$ ` stay bash), and not with `|$ `; a
  `&` may end the line. The value that the variable holds tells how:

  | The value of `x` | `<$ x` | `>$ x`, `2>$ x` |
  |---|---|---|
  | `undefined` (not declared too) | with `&`: gets the stdin of the child, a `stream.Writable`; without: an error | with `&`: gets its stdout or stderr, a `stream.Readable`; without: a `stream.Readable` of the whole output, in `Buffer` chunks |
  | a `stream.Readable` | its bytes are the input | gets another `stream.Readable`: what is left of the one there, then the new output |
  | a string | its bytes in UTF-8 are the input | replaced by the output as a string (UTF-8) |
  | a `Buffer` (`Uint8Array`) | its bytes are the input | replaced by the output as a `Buffer` |
  | a data stream (4) | its values are the input, a line each | the lines of the output are put into it; it is not closed |
  | another iterable | as a data stream | an error |
  | a `stream.Writable`, not a `Readable` | an error | the bytes of the output as they come, below; it is not ended |
  | anything else | an error | an error |

  ```js
  let sorted = "";
  $ bashroom sort -u <$ text >$ sorted
  $ bashroom echo 1 >$ out          // out not declared: a Readable
  $ bashroom echo 2 >$ out          // joined after it
  for await (const c of out) process.stdout.write(c);   // 1, 2
  $ bashroom sort -u <$ i >$ o &    // with &: streams; the line does not wait
  i.end("b\na\n");
  for await (const c of o) process.stdout.write(c);
  $ wait
  ```

  - Without `&`, the line waits for the command, and a status other than 0
    is a failure (`bashroom: exit status N`), unless the reader of a data
    stream stopped first.
  - With `&`, the line starts the command and returns at once, as a
    command line with `&` (8): `wait` waits for it and throws its failure;
    else the failure is written when ShlJS ends. Read the streams: a
    command whose output is not read stops when the pipe is full; so does
    the new command of a joined `Readable` until the one before it is read.
    A string or a `Buffer` for `>$` or `2>$` is then an error, as the
    output is not there when the line returns: use a data stream.
  - A `Readable` for `>$` is one of `Buffer` chunks, as the `input` of
    `|$`, with `&` or without. (A command line puts a data stream in an
    undeclared name of `>$` (6) for now.)
  - A `Writable`, such as the `res` of `http.createServer`, gets the bytes
    as `> ${res}` of a command line does (6): at the pace it takes them,
    with no change, and it is not ended (call `res.end()` after the line).
    If it closes before it is ended, or fails, before the command ends
    (the page went away), the bash and the commands it started are
    stopped (SIGPIPE, then SIGTERM, as a stage before one that ended, 8;
    on Windows, as `> ${res}`), and that is no failure: the line returns. `2>$` takes one too, and `>$` and `2>$` may take the same
    one. A value that is both (a `net.Socket`) is taken as a `Readable`:
    write to it with `|$ `.

    ```js
    res.writeHead(200, { "content-type": "text/plain" });
    $ Q=${q} bashroom grep -F -e "$Q" -- data.txt >$ res
    res.end();
    ```

  - A string keeps the last newline of the output (not as `$(...)` of
    bash). A direction not written is that of ShlJS (the terminal).
  - A name not declared there is declared with `let`, as with `>$` (6). A
    `const` is not assigned: it can hold the input, or a data stream for
    `>$` and `2>$` (`const d = new DataStream()`); else (`undefined`, or a
    string, a `Buffer` or a `Readable` for `>$` and `2>$`) it is an error
    when the line runs.
- `$ brushroom cmd ...` runs the bash text `cmd ...` in the shell of
  brush, a bash-compatible shell in Rust (https://github.com/reubeno/brush,
  MIT), which an addon keeps as long as ShlJS runs. Its variables and
  functions stay from one `brushroom` to the next; it is not a child, and
  no bash is needed.

  ```js
  $ brushroom X=one; f() { echo "f:$1"; }; arr=(p q r)
  $ brushroom echo "$X"; f a; echo "${arr[2]}"    # one, f:a, r
  ```

  - The working directory and the environment variables are those of
    ShlJS at each call (of the stage in a pipeline, as above): a `cd` or
    an `export` in the text lasts to its end only.
  - So does a redirection by `exec` (`exec 3>f`, `exec >f`). On Windows,
    the external commands after `exec 3>f` in the text fail (status 126),
    as brush gives a command no file but 0, 1 and 2 there.
  - The whole line, to its end, is bash, as in `$ bashroom cmd ...`; the
    standard input, output and error are those of ShlJS, and the line
    waits. A status other than 0 is a failure
    (`brushroom: exit status N`). The shell goes on after it, also after
    `exit`.
  - The shell runs one text at a time: a `brushroom` that starts while
    another runs waits for it.
  - Ctrl-C stops the text: the command that runs gets SIGINT, as from a
    terminal, the rest of the text is left, and the line throws
    `brushroom: interrupted` (status 130); the shell stays. On macOS and
    Linux, a command that SIGINT ends stops the text so too, also when
    the SIGINT came from elsewhere (`kill -INT`). In a loop of
    the built-ins of brush (`while :; do :; done`), which Ctrl-C cannot
    stop, a second Ctrl-C ends ShlJS with 130.
  - `$ brushroom cmd ... |$ f`, `$ brushroom cmd ... <$ x >$ y 2>$ z
    [&]` and `NAME=value` before `brushroom` are as those of `bashroom`
    above: the same values, the same failures, and the line returns at
    once with `&` (`$ wait` waits for it). The text runs in the same shell as
    without them, and its variables stay; `NAME=value` is in the
    environment of this text only.

    ```js
    let sorted = "";
    $ Q=${q} brushroom grep -F -e "$Q" -- notes.txt | sort -u >$ sorted
    $ brushroom for f in "${files[@]}"; do wc -l "$f"; done |$ (input) => {
      for (const chunk of input) process.stdout.write(chunk);
    }
    ```

    - When `f` stops reading before the end (or a `>$` Writable goes
      away), the text is stopped, as by Ctrl-C, but with no failure. The
      built-ins of brush are in ShlJS, and do not end by SIGPIPE: a loop
      of them that writes (`while :; do echo y; done |$ f`) cannot be
      stopped, as by Ctrl-C (above).
    - While a text with `&` runs, `brush.NAME` is a `TypeError`, and a
      later `brushroom` waits for it: `$ wait` first.
  - `brushroom` alone is an error; `shljs --brush` (12) is the
    interactive mode of brush. brushroom is not in the browser runtime.
  - The global name `brush` reads and writes the variables of the shell
    from JavaScript, between the runs of `brushroom`:

    ```js
    brush.files = ["a.txt", "b c.txt"];        // an indexed array
    $ brushroom n=${#files[@]}; declare -A m=([k]=v)
    brush.n;                                   // "2"
    brush.m;                                   // { k: "v" }
    delete brush.n;                            // as unset n
    ```

    - Read: a string is a string, an indexed array an array (an index
      not set is a hole), an associative array an object with no
      prototype, and a variable not set `undefined`.
    - Write (`brush.NAME = value`): a global variable of the shell, not
      exported. A string or a number becomes a string; an array of strings
      and numbers an indexed array (a hole is an index not set); a plain
      object of strings and numbers an associative array. Other values
      are a `TypeError`, and so is a name that is not one of bash
      (`[A-Za-z_][A-Za-z0-9_]*`), a readonly variable, and an exported
      variable (an environment variable, which ShlJS sets at each run,
      but for brush's own, such as `HOME` on Windows: write `env.NAME`). Numbers come back as strings.
    - `delete brush.NAME` unsets it (an exported or readonly one is a
      `TypeError`).
    - While a `brushroom` runs (or waits to run), reading or writing is a
      `TypeError` (`brush: a brushroom is running; await it first`).
    - Without the addon, it fails as `brushroom` does (status 127). A name
      `brush` that the script declares hides it, as `env` (5).
  - The addon is the package `@shima3/shljs-brush` (on npm since
    2026-12-20), which ShlJS does not install: install it where ShlJS is
    (in the same project, or both with `-g`). It has the addon built for
    macOS on arm64, Linux on x64 and arm64 (glibc 2.35 or later), and
    Windows on x64, in one package for each
    (`@shima3/shljs-brush-darwin-arm64`, and so on), of which npm installs
    the one for the machine. Without it, `brushroom` fails with status
    127, and with one too old for `shljs --brush` (before 0.1.1), only
    `shljs --brush` does. `SHLJS_BRUSH` names the file of the addon to
    load instead. The source is `brush/` of
    [brushjs](https://github.com/shima3/brushjs): elsewhere (macOS on x64,
    Linux with musl, Windows on arm64), and to try the latest, `npm run
    build-brush` in a clone of brushjs builds it with Rust's cargo, and
    `SHLJS_BRUSH` names the library in its `brush/target/release/`.
- A built-in that fails throws a `ShellError`: status 2 for a wrong use, 1
  for the rest.

**Why:** PLAN 3.10, 5.4, 5.18, 5.21 (as of 4c86a93), 5.44, 5.45, 5.46, 5.51, 5.52, 5.53, 5.54;
shima3/shljs#230–#232, #249, #250.

## 11. await

- A command function becomes `async`, and so does a function where
  ShlJS puts an `await`: one that has a command line (other than one that
  ends in `&`, which is not waited for), or a call of such a function of
  the same file. These calls get `await`, except where the promise is
  used: `f().then(...)`, `.catch(...)`, `.finally(...)`.
- Calls of a function written `async` in the same file get `await` too,
  even one called at once: `const x = f();` and
  `(async () => { ... })();` wait for it. But a function written `async`
  there and called at once whose value goes in a variable does not:
  `const p = (async () => { ... })();` and `p = (async () => { ... })();`
  give the promise, as `.then(...)` does. So
  `Promise.all([f(), g()])` runs `f` and then `g`, one after the other. To
  run them at the same time, use the promise
  (`Promise.all([f().then((x) => x), g().then((x) => x)])`), or put the
  functions in another file.
- A function where no `await` goes stays as it is, and its calls get no
  `await`: `(req, res) => { handle(req, res).catch(report); }`, or a
  function whose command lines all end in `&`.
- Calls of methods (`obj.m()`) and of functions from other files do not:
  write `await`.
- A function that runs commands and is given as a value (to `forEach` or
  `setTimeout`) is not waited for, and ShlJS warns about it: use
  `for ... of` instead.

- At the top level (of a script, and an input of the interactive mode) and
  in a function written `async`, `for (x of y)` becomes
  `for await (x of __shljs.each(y))`: it reads a data stream or a
  `Readable` (an async iterable) as `for await` does, and another iterable
  as `for ... of` does, a value at a time, without waiting for the values
  that are promises. `$ ls >$ files` then `for (const f of files) ...`.
  Each value waits for a turn of the promises, so a loop of a million values
  of an array takes about 0.1 s more. Elsewhere (a function not written
  `async`), write `for await` to read a data stream.

**Why:** PLAN 3.11, 5.5 (as of 4c86a93), 5.36, 5.47, 5.50; shima3/shljs#234.

## 12. Scripts and the interactive mode

```
shljs script.shljs [ARG ...]   # run a script
shljs --emit script.shljs      # print the JavaScript it becomes
shljs                          # the interactive mode, in JavaScript
shljs --sh                     # the interactive mode, in the shell
shljs --brush                  # the interactive mode, in brush (10)
shljs --norc                   # the interactive mode, without the rc file
shljs --version                # print "shljs 0.3.2", the version of package.json
```

- It needs Node.js 22.15 or later.
- In the interactive mode, a line of `$` alone switches between JavaScript
  (prompt `> `, where a command line begins with `$ `) and the shell
  (prompt `$ `, where it needs none).
- `let` and the other declarations of an input stay for the later inputs,
  and so do the names that `>$ name` declared: a later `>$ name` assigns
  to them (`echo 1 >$ out`, then `echo 2 >$ out`).
  An input that is not a whole statement is read on.
- An input cannot have `import` declarations (`import command` too): it is
  an error that names the rc file (14), where `import command` goes, and
  suggests `await import(...)` for values. `await import` gives values,
  not names that command lines call.
- In the interactive mode, an uncaught `ShellError` is written as
  `shljs: message`, and the next input is read. Another exception is shown
  as `Uncaught ...`.
- In the shell mode, Tab completes file names; in JavaScript, JavaScript;
  in brush (below), names of commands too. A name goes into the line so
  that it is one word: after `my`, Tab gives `my\ file.txt`, with `\`
  before a blank and the other characters that the line would take for its
  own (`$`, `&`, `(`, `'`, `*` and so on); after `"my` or `'my`, it stays in
  the quotes (`"my file.txt`), and you close them. What is typed stays as it
  is, and is read as the line reads it, so `my\ f` and `"my f` are completed
  too. A word with a value in it (`${dir}/f`) is not completed, and a name
  with a newline is not offered.
  The history is kept in `~/.local/state/shljs/history`
  (`$XDG_STATE_HOME/shljs/history` when `XDG_STATE_HOME` is an absolute
  path) when the input is a terminal. A `~/.shljs_history` of an older
  ShlJS is moved there the first time, when there is no history there yet.
- When the input is not a terminal, the lines are given one at a time,
  each after the input before it ended; commands cannot read that input.
- The rc file and the settings: 14. Job control: 15.
- `shljs --brush` (not with `--sh`) is the interactive mode with brush
  (10) in place of the shell mode: prompt `brush$ `, and `$` alone
  switches between it and JavaScript.
  - A line goes to brush as it is, as `$ brushroom LINE` would, without
    the forms of ShlJS (`|$`, `${...}`), but for `<$ x`, `>$ x`, `2>$ x`
    and a `&` after them at the end of the last command, which are as of
    `$ brushroom` (10): `x` is a variable of JavaScript. A here-document
    may follow (`cat <<EOF >$ x`). Elsewhere (`a >$ x | b`) they are an
    error, and nothing runs; `> '$'` writes to a file named `$`.

    ```
    brush$ $
    > let x = ""
    > $
    brush$ ls | sort >$ x
    ```

    Without the `let`, `x` gets a `Readable`. When the status is not 0,
    `x` is not set: for a `grep` that may find nothing, write
    `{ grep pat file || true; } >$ x`.
    Variables and functions stay for the next lines; in JavaScript, they
    are `brush.NAME`. `$ ls` in JavaScript is a command of ShlJS, not of
    brush.
  - A text that stops at its end (`if` without `fi`, an open quote, a
    here-document, a line that ends with `|`, `&&` or `\`) is read on.
  - Tab completes the name of a command where one is written (at the start
    of a line, after `|`, `&&`, `;`, `then`, `NAME=value` and so on): the
    commands in `PATH`, and the aliases, functions, built-ins and reserved
    words of brush. For other words, and when no command matches, it
    completes file names. While a `brushroom` runs (a line with `&`), only
    the commands in `PATH` are there.
  - A `cd` in brush stays: the working directory of ShlJS becomes that of
    brush after each line, and `PWD` and `OLDPWD` of brush stay to the next
    line (`cd -` works), on Windows too, while ShlJS stays there.
  - A redirection by `exec` (`exec 3>f`, `exec >f`) does not stay to the
    next line, unlike in bash (10).
  - `exit [N]` (not in a subshell `( ... )`) ends ShlJS with the status N.
    Another status that is not 0 is shown as `brushroom: exit status N`.
  - Ctrl-C is as for `brushroom` (10). In a loop of the built-ins of
    brush, the second Ctrl-C ends ShlJS, and what the inputs declared is
    lost.
  - `&`, `jobs` and `wait` work in brush, but `$!` is empty (brush 0.6.0),
    and `fg`, `bg` and Ctrl-Z do not: brush is not a shell with job
    control. In JavaScript, the job control of ShlJS (15) is there.
  - Without the addon, it fails at the start, with status 127.
- A script, and a `.shljs` file that it imports, is transpiled with a
  source map in it, and the script mode turns source maps on: the line and
  the column of an exception, and the line shown under it, are those of
  the `.shljs` file, also inside the `${...}` of a command line. The rest
  of the code of a command line points to its `$`. `--emit` prints the
  JavaScript without the source map. The inputs of the interactive mode
  and the rc file have none.

**Why:** PLAN 3.12, 5.6, 5.7, 5.15, 5.17, 5.20 (as of 4c86a93), 5.30, 5.34, 5.54, 5.56, 5.57;
shima3/shljs#266, shima3/shljs#269.

## 13. The names of commands, and aliases

The first word of a command is looked up in this order:

1. a command function in scope that has the name of a built-in command;
2. the built-in command;
3. an alias;
4. a command function in scope, or one imported with `import command`, or
   one of a namespace (below);
5. an external command.

So a command function overrides a built-in command, as a function of bash
does: in `function$ cd(args, input, output) { $ cd ${args} && ls }`, the
`cd` of the body is the built-in, and `$ builtin cd ${dir}` runs the
built-in anywhere.

- A quoted first word (`'cd'`, `'upper'`), `${"cd"}` and a path are always
  the external command. Unlike bash, `'cd'` is not the built-in. macOS has
  `/usr/bin/cd`, which runs and changes nothing.
- In the body of a command function, its own name is the external command,
  so that a function can wrap the command of its name: in
  `function$ grep(args, input, output)`, `$ grep --color=auto ${args}` runs
  the external `grep`. To call itself, write `${grep}`.
- `import command { lower, upper as up } from "./cmds.shljs"` and
  `import command shout from "./shout.shljs"` make the names callable by
  their names. A value that is not a command function is an error when it
  runs.
- `import command * as cmds from "./cmds.shljs"`: a bare first word that no
  name in scope declares is looked up in `cmds` when it runs. A command
  function of that name is called; anything else is an external command.
- In the interactive mode, the command functions and namespaces of earlier
  inputs and of the rc file are called by their names too.

Aliases:

- `alias NAME=words` makes an alias, as in bash: `$ alias ll='ls -l'`, then
  `$ ll src`. Quotes and `\` in the words work as in a command line; `$`
  stays as it is.
- `alias NAME=${...}` keeps the value: a command function
  (`$ alias up=${upper}`, then `$ ls | up`), an array of words, or a string
  (one word). Anything else is an error. `alias -f NAME...` is
  `NAME=${NAME}` for each name, for command functions only.
- An alias replaces a bare first word when the command runs. A first word
  that is another alias is replaced too; a name is not replaced twice
  (`alias ls='ls -F'` works).
- An alias holds words only: no pipes, redirections or `&&` (write a
  command function for those).
- There is one table for the process, with no scope: an `alias` in an `if`
  works once the `if` has run.
- `alias` alone lists the aliases, by name; `alias NAME` shows one;
  `unalias NAME...` removes them. A missing name is status 1.
- A name cannot have blanks or any of `= / ' " $ \ | & ; < > ( )`, and cannot
  be that of a built-in command; nor can the first word of the alias.

**Why:** PLAN 5.18, 5.20, 5.21, 5.22 (as of 4c86a93); shima3/shljs#29,
#44, #50.

## 14. The rc file and the settings

Before its first prompt, the interactive mode runs the rc file
`~/.config/shljs/rc.shljs` (`$XDG_CONFIG_HOME/shljs/rc.shljs` when
`XDG_CONFIG_HOME` is an absolute path; `~` is the home directory,
`%USERPROFILE%` on Windows), unless `--norc` is given. Scripts do not read
it.

It is a `.shljs` file, also with `--sh`: JavaScript, with command lines
after `$ `. What it declares (constants, functions, command functions,
aliases) is there for the inputs:

```js
import { today } from "./lib.js";   // ~/.config/shljs/lib.js
function$ up(args, input, output) {
  for await (const x of input) output.put(x.toUpperCase());
}
$ alias ll='ls -l'
```

- Its `import` declarations become `const ... = await import(...)` and run
  first. A relative path or a package in them, or in `import("...")` with a
  string, is resolved from the rc file: `"./lib.js"` is
  `~/.config/shljs/lib.js`, and `"foo"` may be in
  `~/.config/shljs/node_modules`. `import()` with any other argument, or in
  a command line, is from the working directory.
- The names they bring are values, not live bindings. Like every `const`
  and `let` of the interactive mode, they cannot be declared again in a
  later input.
- A failure is shown with the file and the line, and the interactive mode
  goes on without the rest of the file, as a script stops: write a command
  that may fail as `$ ssh-add || true`, or in `try { ... } catch {}`.
- Without an rc file, the interactive mode runs the standard rc file of
  ShlJS (`lib/rc.shljs` in the package, shown as `(default rc)`), so
  that glob (20) works, and greets you (4):

  ```js
  import command { shljs as glob } from "shljs/glob";
  import { greet } from "shljs";
  greet(shljs.mode);
  ```

  With an rc file, only that file runs: copy the lines you want into it.
  For glob, copy the first line, or choose another glob (`bash_like`,
  `zsh_like`, your own); for the greeting, the other two. `--norc` runs
  neither. A missing rc file says nothing.
- The interactive mode can import `.shljs` files
  (`await import("./x.shljs")`) and `"shljs"`, as a script can.

The global name `shljs` of the interactive mode holds its settings:

- `shljs.prompt`: the prompt, for both modes: a string, or a function
  called for each prompt (unset: `> ` and `$ `).
- `shljs.mode`: the mode, `"js"`, `"sh"` or `"brush"` (12), to read only.
- `shljs.preexec`: what is shown before an input runs: a string, or a
  function given the input.
- `shljs.postexec`: what is shown after an input ran, before the prompt: a
  string, or a function given `{ input, ms, failed }` (the input, how long
  it took, and whether it ended by an exception, Ctrl-Z included).

The functions are not async and cannot run command lines; one that throws
or returns a Promise is told about once, and the default is used. The
prompt of a continued input cannot be set. For the time, the user, the host
and the directory:

```js
import { hostname, userInfo } from "node:os";
shljs.prompt = () => `[${new Date().toTimeString().slice(0, 8)}] ${userInfo().username}@${hostname()}:${process.cwd()} ${shljs.mode === "sh" ? "$" : ">"} `;
shljs.postexec = ({ ms, failed }) => (failed ? `(failed after ${ms} ms)\n` : "");
```

**Why:** PLAN 5.20 (as of 4c86a93), 5.30, 5.40; shima3/shljs#39–#42.

## 15. Job control and the helper

Job control works in the interactive mode from a terminal, on macOS and
Linux, with the helper `shljs-job` (Rust, in `helper/`). `npm install`
builds it when Rust's cargo is there, and goes on without it when not; the
interactive mode then says at its start that there is no job control, how
to get cargo (rustup, https://rustup.rs), and the folder of ShlJS where to
build it later:

```sh
npm run build-helper
```

The package on npm (published by publish.yml) has the helper built
for macOS (arm64, x64) and Linux (x64, arm64), and builds nothing. On
another system, such as FreeBSD, npm 11.20 and later does not run the
install script of the package unless it is allowed (`allowScripts`), so the
helper is not built even with cargo. Build it in the folder that the
interactive mode names, such as `$(npm root -g)/@shima3/shljs` for
`npm install -g @shima3/shljs`. The package is @shima3/shljs, as npm refused
the name shljs; the command and `import ... from "shljs"` are as before.

- Ctrl-Z stops the pipeline that runs: it becomes a job,
  `[1]+  Stopped  command` is shown, and the rest of the input is dropped.
- `jobs` lists the jobs (`[N]+  Stopped|Running  command`); `fg [%N]` brings
  one to the front and waits for it, and `bg [%N]` lets it go on behind.
  Without `%N`, it is the current job, the one marked `+`. Without job
  control, the three are errors (status 1).
- A list with `&` is a job too: `[1] command &` is shown, and
  `[1]+  Done` or `[1]+  Exit N` when it ends, without waiting for the
  prompt.
- The words of a job are shown quoted where the shell would need it:
  `sh -c 'echo a; b'`. A command function is shown by its name.
- Ctrl-C goes to the external commands of the job in the front.
- A pipeline of command functions only does not stop at Ctrl-Z.
- `>$ name` in a stopped job keeps its stream, which goes on when the job
  does; `>$ [pattern]` sets nothing.
- On macOS, the helper also joins the external commands of a pipeline by OS
  pipes, in scripts too. Without it they are joined by sockets, as Node.js
  makes them, and a command such as `yes` in `yes | head` fails now and then
  with "Socket is not connected". On Linux, they are joined by FIFOs made
  in a temporary directory.

**Why:** PLAN 5.6, 5.7, 5.10, 5.11, 5.15, 5.19, 5.25 (as of 4c86a93), 5.41;
shima3/shljs#36, #37, #58, #83.

## 16. Windows

Run ShlJS with the commands of Git Bash in the `PATH`. Tested in Git Bash
and PowerShell.

- ShlJS adds `noglob` to `MSYS` for the commands, so that commands of Git
  Bash (MSYS) such as `printf` and `sh` do not expand `*` or `{a,b}` in
  their arguments. They still parse quotes and `\` in their command line
  again, so those may not reach them as written.
- Output put into a data stream is read as UTF-8, or else in the code page
  of the console (Shift_JIS for 932).
- `cd` takes paths of Git Bash (`/c/Users`), and others through
  `cygpath -w` when it is there.
- `>>` to a file goes through ShlJS, since commands of Git Bash cannot write
  to a file that Node.js opened to append.
- A command function that reads the console ends its input at a line of
  Ctrl-D or Ctrl-Z alone (Enter after it). An external command that reads
  the console ends as that command does (Node.js does not end on Ctrl-Z).
- There are no signals and no job control. External commands in a pipeline
  are joined by ShlJS, which passes the bytes on. In `bashroom` (10),
  Ctrl-Z does nothing.
- Glob (section 20) separates names with `/` only: write `C:/Users/*`, not
  `C:\Users\*` (there `\` keeps the next character as it is). A pattern of
  Git Bash (`/c/Users/*`) is read through the conversion of `cd`, and the
  names keep the form written. Matching keeps case, as bash in Git Bash
  does, and looks at a leading `.`, not at the hidden attribute. A command
  line is at most 32767 characters on Windows: for many names, pass them
  through a pipe (`$ glob 'build/*.o' | xargs rm`).

**Why:** PLAN 5.3, 5.8 (as of 4c86a93), 6, 5.44; shima3/shljs#1–#4, #59, #60.

## 17. The browser runtime and its server

A prototype: pages in the browser run `.shljs` code, and the external
commands of their command lines run on a server.

```js
import { serve } from "shljs/server";
serve({ web: "web", root: "data", allow: ["printf", "tail"], port: 8080 });
```

`serve(settings)` starts an HTTP server:

- `web`: the folder of the pages. A `.shljs` file is served transpiled for
  the browser, with a source map in it, so that the developer tools of the
  browser show and stop in the `.shljs` file; and the browser runtime at
  `/shljs/runtime.js`; a page maps `"shljs"` to it with an import map.
- `root`: the folder where the commands run; the pages see it as `/`, and
  files and working directories cannot go out of it (`..` stops at `/`).
- `allow`: the names of the external commands that the pages may run.
- `showEnv` and `takeEnv`: the environment variables that the pages get,
  and those that they may set for their commands.
- `limits` (below), `port` and `host` (8080, `127.0.0.1`) or `listen`,
  `hosts`, `origins` and `refused` (below).

The browser runtime exports `version` (4) too: the version of the ShlJS of
the server that served it, which it gets with the environment. It does not
export `greet`, as a page has no interactive mode.

In the page, the stages of external commands that follow each other go to
the server in one request, and command functions run in the browser. The
built-ins are `cd`, `export`, `wait` and `env` (to show it); `bashroom` is
an error, as the page has no terminal. Output without
a redirection goes to `console.log` and `console.error`. Command functions
or `<$` feeding an external command, file redirections of command
functions, aliases and job control are not made. A `~` at the start of a
word (5) is an error, as the page does not know the home of the server;
write `${env.HOME}` if the server shows `HOME`.

What the server runs:

- Only the command lines written in the `.shljs` files of `web`, read when
  the server starts, with the values of their `${...}`: a page cannot ask
  for `tail /etc/passwd` unless a file has that line. Redirections written
  in the line cannot be left out.
- The first stage gets no input from the server.
- The limits (`limits`, each in place of the default; `null` for none):
  64 requests running in all, 8 from one client, 50 a second from one
  client (a burst of 100), `>>` to a file of less than 10 MB, no limit of
  time (`maxTime`). A client is its address, or with `trustProxy`, the last
  address of `X-Forwarded-For`. A request over a rate gets 429 with
  `Retry-After`, and the browser runtime waits and sends it again. A
  request counts until its commands end.
- The commands of a request stop when the page goes away, after `maxTime`,
  and when the server ends (Ctrl-C).

Who may ask:

- `Host` must be a name of this machine (`127.0.0.1`, `localhost`, `[::1]`
  with the port), the address that the connection came to, or one of
  `hosts`, in lower case; others get 403, against DNS rebinding, and
  `refused(host)` is told once for each name (by default, a line on the
  standard error).
- `Origin`, if any, must be `http://` of those, or one of `origins` (by
  default `http://` and `https://` of each of `hosts`).
- A `POST` must be `application/json`.
- `listen: [{ host, port }, ...]` makes a server for each place, and
  `serve` gives back the servers.
- There is no authentication and no TLS: listen on the LAN only where you
  trust it, and put a reverse proxy in front for the Internet (not made
  yet, PLAN 5.28).

The samples `examples/board` (ShlJS) and `examples/board-node` (plain
JavaScript) are a board that several browsers draw on. Both take
`[[ADDR]:PORT ...]`: `PORT` (8080 by default) on 127.0.0.1, `:PORT` on all
the addresses, `ADDR:PORT` or `NAME:PORT` on one; they print the URLs to
open. See their READMEs.

**Why:** PLAN 5.14, 5.24, 5.26, 5.27, 5.28 (as of 4c86a93), 5.34, 5.39, 5.40, 5.43,
5.44; shima3/shljs#53, #66, #68–#74.

## 18. Editors

`editors/` colours ShlJS files (`*.shljs`, and scripts whose `#!` line
names `shljs`): command lines as in a shell, the rest as JavaScript, and
`function$ name` as a function. In a command line, the wildcards of glob
(`*`, `?` and a closed `[...]`, section 20) are coloured as operators.

- VS Code (`editors/vscode`): link the folder into the extensions of VS
  Code and reload the window.

  ```sh
  ln -s "$PWD/editors/vscode" ~/.vscode/extensions/shljs
  ```

  To try it without installing:
  `code --extensionDevelopmentPath="$PWD/editors/vscode" test/scripts/list.shljs`.

- Emacs 29 or later (`editors/emacs/shljs-mode.el`, derived from js-mode):
  add to your init file

  ```elisp
  (add-to-list 'load-path "/path/to/shljs/editors/emacs")
  (require 'shljs-mode)
  ```

  To try it without changing your init file:
  `emacs -Q -L editors/emacs -l shljs-mode test/scripts/list.shljs`.

Both read lines with regular expressions, so they do not check where a
statement begins. There is no completion, no error display and no source
map.

**Why:** PLAN 5.9, 5.13, 5.20 (as of 4c86a93).

## 19. Benchmarks

`bench/run.sh` measures ShlJS against ConJS of
[ConMa](https://github.com/shima3/conma), which has command lines of the
same form, and against Node.js for plain JavaScript (bench/README.md). CI
does not run it.

**Why:** PLAN 5.16 (as of 4c86a93); shima3/shljs#26.

## 20. Glob

A pattern word (section 5) is expanded by the command function named
`glob` where the line stands, as a bare first word finds a command function
(section 13): a `function$ glob` or a name of `import command`. The module
`shljs/glob` has three to choose from:

```js
import command { bash_like as glob } from "shljs/glob";
$ ls *.txt
```

In the interactive mode, the import is in the rc file; without an rc file,
the standard one imports `shljs` (14). A script that
uses a `glob` of its own should carry its definition (or the import of it),
so that it runs on other machines as it does on yours.

All three take `*` (any characters but `/`), `?` (one character but `/`),
`[abc]`, `[a-z]`, `[!abc]` and `[^abc]`, part by part between `/`, and give
the names in the form written (`src/*.js` gives `src/a.js`). A name that
begins with `.` matches only a part that begins with `.`; `.` and `..`
never match. None of them has `{a,b}`, `~` or extended patterns. They are
like bash and zsh, not the same, and may change.

A wildcard matches with case. A part without one (`sub` and `README.md` in
`sub/*/README.md`) differs:

- `shljs` compares it with the names in the folder, with case, so that it
  gives the same names on every file system.
- `bash_like` and `zsh_like` ask the file system, as bash and zsh do: on
  Windows and on macOS (by default) `*/readme.md` also finds
  `sub/README.md`, and gives it as written, `sub/readme.md`.

| | No match | Order | `**` |
|---|---|---|---|
| `bash_like` | the word as written, status 0 | the locale's (`Intl.Collator`) | as `*` |
| `zsh_like` | `no matches found`, status 1 | the locale's | `**/` crosses folders |
| `shljs` | `no match`, status 1 | code points | as `*` |

The three are written in ShlJS, in `lib/glob.shljs` of the package: read
it as a model for one of your own.

How `glob` is called, for one of your own:

- `args` is `[pattern]`. A quoted character of the word comes with `\`
  before it when it is one of `*?[]!^-\`: `"a*"/*.txt` gives
  `a\*/*.txt`. Called as a command (`$ glob ${pat}`), it gets the value as
  it is, so `\` escapes there too.
- `cwd()` (from `"shljs"`) is the working directory of the line.
- The values it puts replace the word, in order, as strings; none removes
  the word.
- Status 0 uses them. Another status fails the line before it runs, with a
  `ShellError` of that status (`||` catches it); the function writes its
  own message to the standard error.
- It is called once for each pattern word, when its pipeline runs.

`shljs/glob` also exports `matches(pattern, name)` (whether a part
matches a name), `unescape(pattern)` and `isPattern(pattern)`.

A pattern is text, not expanded, in `${...}`, template literals (also
where they are joined with a pattern word: `${dir}/*.txt`),
`NAME=value` before a command, and the values of `export` and `alias`.
Not made: glob in the browser runtime, where a pattern word is an error.

A command line too long for the system (on Windows, 32767 characters) is
a `ShellError` with status 126 that suggests a pipe:
`$ glob 'build/*.o' | xargs rm`.

**Why:** PLAN 5.29, 5.31, 5.36; shima3/shljs#77, #78.

## 21. Test coverage

```sh
npm run coverage
```

runs the tests of `npm test` and measures which lines of `bin/`, `src/`
and `lib/` they run, with the coverage of Node.js
(`--experimental-test-coverage`; no package is added). The ShlJS of `lib/`
is measured through the source maps that the transpiler makes (12). It prints, for each
file, the percentage of lines, branches and functions, and the lines that
no test ran. The `shljs` processes that the tests start are counted too.

It does not measure `src/browser/runtime.js` (it runs in a browser), the
helper (Rust) or the editor modes. In a `.shljs` file, all the code of a
command line counts on the line of its `$`. CI does not run it, and there is no lower limit: it shows where tests
could be added.

The numbers differ from machine to machine: the tests that need signals,
job control or the helper are skipped on Windows and where the helper is
not built, and the lines that only they run count as not run (on Windows,
`src/runtime.js` and `src/repl.js` are lower than on macOS).

**Why:** PLAN 5.33, 5.34.
