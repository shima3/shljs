# ShlJS reference

This copy has only the sections of the reference that this work needs: 1 2 4 5 6 7 8 10 11.
A number in brackets, such as (13), may name a section that is not here.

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
  becomes `for await` (3).
- When the reader stops first (`break`), the rest of the values are dropped,
  and `put` throws `ReaderStopped`, which ends the writing command function.
  That is not a failure (8).
- A command function that writes much can wait for the reader:
  `await output.put(x)`.

`"shljs"` also exports `ShellError` (8), `ReaderStopped`, `Interrupted`
(9), `command` (3) and `cwd` (10).

`"shljs"` is not looked up in `node_modules`: the `shljs` command gives
its own runtime for it when it runs a script (12), so the import works
with the package installed as `@shima3/shljs` (npm refused the name
shljs), and needs no entry in `package.json`.

**Why:** PLAN 3.4, 5.2, 5.5 (as of 4c86a93), 5.36.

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

**Why:** PLAN 3.5, 5.1, 5.4, 5.12 (as of 4c86a93), 5.29, 5.36; the value `undefined` is open (PLAN 6).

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

**Why:** PLAN 3.6, 5.2, 5.11 (as of 4c86a93), 5.29, 5.36.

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
  (4), is not a failure: `$ yes | head -1`.
- `||` and `&&` catch a `ShellError` only. Any other exception goes on.
- The failure of a command run with `&` is got by `wait`. If nothing waits
  for it, it is written to the standard error, and does not change the exit
  status of the script.

**Why:** PLAN 3.8, 5.3, 5.4 (as of 4c86a93).

## 10. Built-in commands

`cd`, `export`, `exit`, `wait`, `jobs`, `fg`, `bg`, `alias`, `unalias`,
`builtin` and `env`.

- `jobs` and `alias` without definitions can be in a pipeline and take
  redirections (`$ alias | grep ll`, `$ jobs > jobs.txt`), but cannot end
  in `&`.
- `export`, `exit`, `wait`, `fg`, `bg`, `unalias` and `alias` that defines
  change the state of ShlJS, and cannot be in a pipeline, take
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
- A built-in that fails throws a `ShellError`: status 2 for a wrong use, 1
  for the rest.

**Why:** PLAN 3.10, 5.4, 5.18, 5.21 (as of 4c86a93).

## 11. await

- A command function becomes `async`, and so does a function where
  ShlJS puts an `await`: one that has a command line (other than one that
  ends in `&`, which is not waited for), or a call of such a function of
  the same file. These calls get `await`, except where the promise is
  used: `f().then(...)`, `.catch(...)`, `.finally(...)`.
- Calls of a function written `async` in the same file get `await` too,
  even one called at once: `const x = f();` and
  `const p = (async () => { ... })();` wait for it. So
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

**Why:** PLAN 3.11, 5.5 (as of 4c86a93), 5.36.

