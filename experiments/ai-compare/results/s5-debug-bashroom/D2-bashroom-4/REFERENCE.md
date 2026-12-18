# ShlJS reference (bashroom lines)

This copy has only what bashroom lines need: the parts of sections 1, 5, 8,
10 and 11 of the reference of ShlJS that say how a script runs commands of
bash. A number in brackets, such as (6), may name a section that is not
here. (Cut from docs/REFERENCE.md of shima3/shljs at cc6b6c0 for PLAN 5.37,
the debugging round in bashroom.)

ShlJS is JavaScript with lines that run commands. In this script, they are
bashroom lines: a line that begins with `$ ` (a dollar and a blank) and
then, after `NAME=value` words if any, `bashroom`. The rest of such a line
is a command of real bash, as it is written.

## 1. Command lines

A line whose first characters after its indentation are `$ ` (a dollar and a
blank), where a statement begins, is a command line. It ends at the end of
the line.

```js
for (const f of files) {
  $ F=${f} bashroom wc -l "$F" >> counts.txt
}
```

- A `$ ` in a string, a template literal or a comment is not a command line.
- A command line can also be the body of `if (...)`, `else`, `while (...)`,
  `do` or `for (...)` without braces, on the same line or the next:
  `for (const f of files) $ F=${f} bashroom rm -- "$F"`. It runs to the end
  of the line, so `else` and the `while` of `do` go on the next line.
  There, `>$` cannot declare a name: declare it before.
- Anywhere else, a `$ ` after other code on the line is an error: a command
  line begins its own line.

## 5. Words and expansion

The words before `bashroom` (`NAME=value`) are those of ShlJS:

- A bare word is a string.
- `${expression}`: the value, made a string.
- A template literal `` `a${x}b` `` is one word, the joined string.
- A bare word joined with `${...}` or a template literal is one word too,
  as in bash: `T=png:${tmp}`, `F=${dir}/x.txt`. A value that is an array is
  an error there. A promise is an error too (an `await` forgotten).
- `~` at the start of the value, outside quotes, alone or before `/`, is
  the home directory: `D=~/src`.
- `'...'` and `"..."` are quotes; `${...}` in `"..."` is not expanded. In
  `"..."`, `\` works only before `"`, `\`, `$`, `` ` `` and a newline, as in
  bash. Outside quotes, `\` puts the next character into the word as it is.
- Environment variables: the global name `env` is `process.env`.
  `${env.HOME}` reads one; `env.NAME = "x"` passes it to all the commands
  run later. A name `env` that the script declares hides it.
- `NAME=value` before `bashroom cmd ...` gives the command an environment
  variable for that command only, as in bash (10).

## 8. Failures

- A failure throws a `ShellError` (exported by `"shljs"`:
  `import { ShellError } from "shljs";`). It has `status` (a number) and
  `signal`.

## 10. bashroom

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

**Why:** PLAN 5.44, 5.45, 5.46, 5.51, 5.52, 5.53.

## 11. await

- A function where ShlJS puts an `await` becomes `async`: one that has a
  command line (other than one that ends in `&`, which is not waited for),
  or a call of such a function of the same file. These calls get `await`,
  except where the promise is used: `f().then(...)`, `.catch(...)`,
  `.finally(...)`.
- Calls of a function written `async` in the same file get `await` too,
  even one called at once: `const x = f();` and
  `(async () => { ... })();` wait for it. But a function written `async`
  there and called at once whose value goes in a variable does not:
  `const p = (async () => { ... })();` gives the promise, as `.then(...)`
  does.
- A function where no `await` goes stays as it is, and its calls get no
  `await`: `(req, res) => { handle(req, res).catch(report); }`.
- Calls of methods (`obj.m()`) and of functions from other files do not:
  write `await`.
- A function that runs commands and is given as a value (to `forEach` or
  `setTimeout`) is not waited for, and ShlJS warns about it: use
  `for ... of` instead.
- At the top level and in a function written `async`, `for (x of y)` reads
  a `Readable` (an async iterable) as `for await` does, and another
  iterable as `for ... of` does. Elsewhere, write `for await`.
