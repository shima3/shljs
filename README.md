# ShlJS

ShlJS (Shell-like JavaScript) is JavaScript with shell command lines. A line that begins with `$ ` (after any indentation) at the start of a statement runs a command:

```js
function$ upper(args, input, output) {
  for (const x of input) output.put(x.toUpperCase());
}

for (const f of ["a.txt", "b.txt"]) {
  $ wc -l ${f} >> counts.txt
}
$ ls | upper >$ names
```

`function$ name(args, input, output) { ... }` defines a command function, with the name on the same line ([docs/REFERENCE.md](docs/REFERENCE.md), 3; it was written `command function` before 2026-12-05).

A script gets the classes of the runtime with `import { DataStream, ShellError } from "shljs"`.

A command function exported from a `.shljs` file is a command function where it is imported too. A function of a plain JavaScript module becomes one with `command` (docs/REFERENCE.md, 3); write it as an `async function` that reads its input with `for await`, since ShlJS does not transpile it:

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

- External commands and command functions (written in JavaScript) join in the same pipeline. JavaScript values flow between command functions as they are; they become lines only at the boundary with an external command.
- `>$ name` puts the output into a data stream in a variable; with `&` at the end, the script goes on while the command runs. `>$ [n]` destructures the output into names (docs/PLAN-ja.md, 5.11).
- A failed command throws an exception that carries the exit status.
- It has an interactive mode with job control.

ShlJS is a transpiler to Node.js JavaScript, with a helper written in Rust for job control. What is made is described in [docs/REFERENCE.md](docs/REFERENCE.md); the plan and the design are in [docs/PLAN-ja.md](docs/PLAN-ja.md) (Japanese).

## Quick start

ShlJS is not on npm yet: clone it and install it with npm. It needs Node.js 22.15 or later.

```sh
git clone https://github.com/shima3/shljs.git
cd shljs
npm install
npm install -g .
```

`npm install` installs acorn and, on macOS and Linux, builds the helper of job control if Rust's cargo is there (see below). `npm install -g .` puts the command `shljs` among npm's global commands, as a link to the clone: after `git pull`, it runs the new code. npm 11 warns there that it did not run the install script of shljs (`allowScripts`); you need not allow it, since `npm install` has built the helper. To try ShlJS without it, write `bin/shljs.js` in place of `shljs`.

Write a script, `hello.shljs`:

```js
function$ upper(args, input, output) {
  for (const x of input) output.put(x.toUpperCase());
}

const name = "world";
$ echo hello ${name} | upper
$ printf '%s\n' apple banana cherry >$ [...fruits]
console.log(`${fruits.length} fruits: ${fruits.join(", ")}`);
```

and run it:

```
$ shljs hello.shljs
HELLO WORLD
3 fruits: apple, banana, cherry
```

`shljs --emit hello.shljs` prints the JavaScript it becomes. With no script, `shljs` starts the interactive mode, in JavaScript; a command line there begins with `$ `, and a line of `$` alone switches to the shell, where it needs none:

```
> const n = 6 * 7
> $ echo ${n}
42
> $
$ echo ${n + 1}
43
```

Job control (Ctrl-Z, `jobs`, `fg`, `bg`) on macOS and Linux needs the helper. If `npm install` could not build it (no cargo), the interactive mode says so at the start: install cargo and run `npm run build-helper` (Running). On macOS it also joins external commands in a pipeline by OS pipes; without it, `yes` in `yes | head` fails now and then (Running). On Windows, run ShlJS with the commands of Git Bash in the `PATH` (Running, the end).

## Running

Stage 7 runs pipelines (`|`) of external commands and command functions, with redirections (`<`, `>`, `>>`, `<$`, `>$`, `2>`, `2>&1`), lists of them (`&&`, `||`, `;`, `&` at the end), and the built-in commands `cd`, `export`, `exit`, `wait`, `jobs`, `fg`, `bg`, `alias`, `unalias`, `builtin` and `env`. `jobs` and `alias` without definitions can be in a pipeline and take redirections (`$ alias | grep ll`, `$ jobs > jobs.txt`); the other built-ins change the shell, and cannot, but for `cd`. `cd` sets `PWD` and `OLDPWD`, as in bash (not on Windows). The commands of a pipeline of two or more, and a list with `&`, have a working directory of their own, as a subshell of bash: `cd` there changes only theirs (`$ cd sub | ls` does not change where ShlJS is), and the external commands and the files of redirections there are found from it, also in the command functions they run. JavaScript's `fs` and `process.cwd()` are not; `cwd()` from `"shljs"` tells it. `env [-i] [-u NAME] [-C DIR] [NAME=value]... [command [args]...]` runs a command, also a command function or `cd`, with those changes, on Windows too; to run some commands in a directory and come back, as `(cd sub && make)` of bash, put them in a command function and run `$ env -C sub build`. `env` alone shows the environment. The built-in `env` is not the JavaScript name `env` (`process.env`); `${"env"}` runs the external `env` (docs/PLAN-ja.md, 5.21). A function that has a command line becomes `async`, and its calls in the same file get `await` (docs/PLAN-ja.md, 5.5). It needs Node.js 22.15 or later and the package acorn (`npm install`):

```
bin/shljs.js script.shljs [ARG ...]
bin/shljs.js --emit script.shljs     # print the JavaScript it becomes
bin/shljs.js                         # the interactive mode (JavaScript)
bin/shljs.js --sh                    # the interactive mode (shell)
bin/shljs.js --norc                  # the interactive mode, without the rc file
bin/shljs.js --version               # print the version
npm test
```

A command line can also be the body of `if (...)`, `else`, `while (...)`, `do` or `for (...)` without braces, on the same line or the next: `for (const f of files) $ rm ${f}` (docs/PLAN-ja.md, 5.13). It runs to the end of the line, so `else` and the `while` of `do` go on the next line: in `if (c) $ a else $ b`, `else $ b` are arguments of `a`. On the same line, a `$ ` followed by `(`, `.`, `=`, `/` or a backquote stays JavaScript (`if (c) $ (x);`); write such a command line on the next line. There, `>$` cannot declare a name: declare it before (`let n; if (c) $ grep -c x f >$ [n]`).

The global name `env` is `process.env`: `${env.HOME}` reads an environment variable, and `env.NAME = "x"` (like `$ export NAME=x`) passes it to the commands run later.

`NAME=value` before a command gives it an environment variable for that command only, as in bash: `$ LANG=C sort f`, `$ TZ=${tz} date` (docs/PLAN-ja.md, 5.12). It works for external commands, not for command functions.

`alias NAME=words` makes an alias, as in bash: `$ alias ll='ls -l'`, then `$ ll src` (docs/PLAN-ja.md, 5.18). `alias NAME=${...}` keeps the value: a command function (`$ alias up=${upper}`, then `$ ls | up`), an array of words, or a string (one word). `alias -f NAME...` is `NAME=${NAME}` for each name: `$ alias -f up`. An alias replaces a bare first word when the command runs, once; a quoted first word (`'ll'`) or `${"ll"}` is not replaced. An alias holds words only: no pipes, redirections or `&&` (write a command function for those). `alias` alone lists the aliases, and `unalias NAME` removes one.

A command function is called by its name, as a function of bash: a bare first word that names a command function (`function$`) in scope where the command line stands calls it (docs/PLAN-ja.md, 5.20): `$ ls | upper`. `${upper}` works too. The order is: a command function in scope that has the name of a built-in command, the built-in command, an alias, a command function (also of a namespace, below), an external command; quote the word for the external command (`$ 'upper'`). So a command function overrides a built-in command, as a function of bash does (a namespace does not): in `function$ cd(args, input, output) { $ cd ${args} && ls }`, the `cd` of the body is the built-in, and `$ builtin cd ${dir}` runs the built-in anywhere. A quoted name is always the external command, also that of a built-in: `$ 'cd'` and `${"cd"}` run the external `cd` (docs/PLAN-ja.md, 5.21, 5.22). In the body of a command function, its own name is the external command, so that a function can wrap the command of its name: in `function$ grep(args, input, output)`, the line `$ grep --color=auto ${args} > ${output}` runs the external `grep` (to call itself, write `${grep}`). Imported functions are called by their names when they are imported with `import command`: `import command { lower, upper as up } from "./cmds.shljs"`, `import command shout from "./shout.shljs"` (an error when the value is not a command function). With `import command * as cmds from "./cmds.shljs"`, a bare first word that no name in scope declares is looked up in `cmds` when it runs: a command function of that name is called, else it is an external command. In the interactive mode, the command functions of earlier inputs (and of the rc file) are called by their names too.

In the interactive mode, a line of `$` alone switches between JavaScript (prompt `> `) and the shell (prompt `$ `, where a command line needs no `$ `).

Before its first prompt, the interactive mode runs the rc file `~/.config/shljs/rc.shljs` (`$XDG_CONFIG_HOME/shljs/rc.shljs` when `XDG_CONFIG_HOME` is set to an absolute path; `~` is the home directory, `%USERPROFILE%` on Windows), unless `--norc` is given (docs/PLAN-ja.md, 5.20). It is a `.shljs` file, also with `--sh`: JavaScript, with command lines after `$ `. What it declares (constants, functions, command functions, aliases) is there for the inputs:

```js
import { greet } from "./lib.js";   // ~/.config/shljs/lib.js
function$ up(args, input, output) {
  for await (const x of input) output.put(x.toUpperCase());
}
$ alias ll='ls -l'
```

Its import declarations become `const ... = await import(...)` and run first. A relative path or a package in them, or in `import("...")` with a string, is resolved from the rc file: `"./lib.js"` is `~/.config/shljs/lib.js`, and `"foo"` may be in `~/.config/shljs/node_modules` (`import()` with any other argument, or in a command line, is from the working directory). The names they bring are values, not live bindings, and like every `const` and `let` of the interactive mode, they cannot be declared again in a later input. A failure in the rc file is shown with the file and the line, and the interactive mode goes on without the rest of the file, as a script stops: write a command that may fail as `$ ssh-add || true`, or in `try { ... } catch {}`. A missing rc file says nothing. The interactive mode can import `.shljs` files (`await import("./x.shljs")`) and `"shljs"`, as a script can.

The global name `shljs` of the interactive mode holds its settings (docs/PLAN-ja.md, 5.20), to write in the rc file or in an input:

- `shljs.prompt`: the prompt, for both modes: a string, or a function called for each prompt (unset: `> ` and `$ `).
- `shljs.mode`: the mode, `"js"` or `"sh"`, to read only (a line of `$` alone switches it).
- `shljs.preexec`: what is shown before an input runs: a string, or a function given the input.
- `shljs.postexec`: what is shown after an input ran, before the prompt: a string, or a function given `{ input, ms, failed }` (the input, how long it took, and whether it ended by an exception, Ctrl-Z included).

The functions are not async and cannot run command lines; one that throws or returns a Promise is told about once, and the default is used. The prompt of a continued input cannot be set. For the time, the user, the host and the directory:

```js
import { hostname, userInfo } from "node:os";
shljs.prompt = () => `[${new Date().toTimeString().slice(0, 8)}] ${userInfo().username}@${hostname()}:${process.cwd()} ${shljs.mode === "sh" ? "$" : ">"} `;
shljs.postexec = ({ ms, failed }) => (failed ? `(failed after ${ms} ms)\n` : "");
```

Job control (Ctrl-Z, `jobs`, `fg`, `bg`) works in the interactive mode from a terminal, on macOS and Linux (tried by the tests on Ubuntu 24.04 and 26.04, docs/PLAN-ja.md 5.10), with the helper built (it needs Rust's cargo, and builds on macOS and Linux only). `npm install` builds it when cargo is there, and goes on without it when not (docs/PLAN-ja.md 5.7); to build it later:

```sh
npm run build-helper
```

On macOS the helper also joins external commands in a pipeline by OS pipes, in scripts too. Without it they are joined by sockets, as Node.js makes them, and a command such as `yes` in `yes | head` fails now and then with "Socket is not connected" (docs/PLAN-ja.md 5.15).

A command line waits for its commands to end unless it ends in `&`, and one with `>$` does too: `$ grep x f >$ hits` waits, a failure is thrown at the line, and `hits` holds all the lines. To read the lines while the command runs (an output that does not end, or one too large to keep), write `$ tail -f log >$ s &` and read `s`; `wait` gets its failure. `>$ [pattern]` puts the output into names as JavaScript destructures an iterable:

```js
$ grep -c TODO ${f} >$ [n]               // like n=$(grep -c TODO f) of bash
$ ls >$ [...names]                       // all the lines
$ git pull >$ [first, ...]               // the first line; the rest read and dropped
```

Unlike `$(...)` of bash, a pattern without `...` takes only as many values as it has places: when the command writes one more, it is stopped (as `head` stops it), and that is not a failure. Write `...` to let it run to the end. The names are set before the rest of the line runs (`$ grep -c x f >$ [n] && echo ${n}`); a pipeline that does not run (after `&&` or `||`) sets nothing.

Outside a command function, read a data stream with `for await`. Write `await output.put(x)` in a command function that writes much. A function given to `forEach` or `setTimeout` that runs commands is not waited for (ShlJS warns about it): use `for ... of` instead. Calls of methods (`obj.m()`) and of functions from other files do not get `await`: write it. On Windows (docs/PLAN-ja.md, 5.8 and 6), ShlJS runs commands with `noglob` added to `MSYS`, so that commands of Git Bash (MSYS) such as `printf` and `sh` do not expand `*` or `{a,b}` in their arguments; they still parse quotes and `\` in their command line again, so those may not reach them as written. Output put into a data stream is read as UTF-8, or else in the code page of the console (Shift_JIS for 932). `cd` takes paths of Git Bash (`/c/Users`). A command function that reads the console ends its input at a line of Ctrl-D or Ctrl-Z alone (Enter after it); an external command that reads the console ends as that command does (Node.js does not end on Ctrl-Z). There are no signals and no job control.

## Benchmarks

`bench/run.sh` measures ShlJS against ConJS of [ConMa](https://github.com/shima3/conma), which has command lines of the same form, and against Node.js for plain JavaScript (bench/README.md).

## Editors

`editors/` has syntax colouring for ShlJS files (`*.shljs`, and scripts that begin with `#!...shljs`): command lines are coloured as in a shell, the rest as JavaScript (docs/PLAN-ja.md, 5.9).

- VS Code (`editors/vscode`): link the folder into the extensions of VS Code and reload the window.

  ```sh
  ln -s "$PWD/editors/vscode" ~/.vscode/extensions/shljs
  ```

  To try it without installing: `code --extensionDevelopmentPath="$PWD/editors/vscode" test/scripts/list.shljs`.

- Emacs 29 or later (`editors/emacs/shljs-mode.el`, derived from js-mode): add to your init file

  ```elisp
  (add-to-list 'load-path "/path/to/shljs/editors/emacs")
  (require 'shljs-mode)
  ```

  To try it without changing your init file: `emacs -Q -L editors/emacs -l shljs-mode test/scripts/list.shljs`.

## License

MIT License. See [LICENSE](LICENSE).
