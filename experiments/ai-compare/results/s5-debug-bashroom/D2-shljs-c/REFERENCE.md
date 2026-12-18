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
the modes, the mode `mode` (`"js"` or `"sh"`; the line is left out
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

## 10. Built-in commands

`cd`, `export`, `exit`, `wait`, `jobs`, `fg`, `bg`, `alias`, `unalias`,
`builtin`, `env` and `bashroom`.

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
- A built-in that fails throws a `ShellError`: status 2 for a wrong use, 1
  for the rest.

**Why:** PLAN 3.10, 5.4, 5.18, 5.21 (as of 4c86a93), 5.44, 5.45, 5.46, 5.51, 5.52, 5.53;
shima3/shljs#230–#232.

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

