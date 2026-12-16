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
- `>$ name` puts the output into a data stream in a variable; with `&` at the end, the script goes on while the command runs. `>$ [n]` destructures the output into names (docs/REFERENCE.md, 6).
- A failed command throws an exception that carries the exit status.
- It has an interactive mode with job control.

ShlJS is a transpiler to Node.js JavaScript, with a helper written in Rust for job control. What is made is described in [docs/REFERENCE.md](docs/REFERENCE.md); the plan and the design are in [docs/PLAN-ja.md](docs/PLAN-ja.md) (Japanese).

## Quick start

ShlJS needs Node.js 22.15 or later. It is on npm as `@shima3/shljs` (npm refused the name shljs); the command is `shljs`:

```sh
npm install -g @shima3/shljs
```

The package has the helper of job control built for macOS (arm64, x64) and Linux (x64, arm64). npm 11 warns that it did not run the install script of the package (`allowScripts`); you need not allow it on those systems, nor on Windows, which has no job control (docs/REFERENCE.md, 16).

On Windows, ShlJS is easier to run in WSL (Windows Subsystem for Linux), where it is ShlJS for Linux: with job control and signals, and with `grep`, `sed` and the other commands in Ubuntu from the start, without Git Bash. In PowerShell run as administrator, install WSL with Ubuntu, and restart Windows:

```powershell
wsl --install
```

Ubuntu has no Node.js at first. Install it and npm, which is a package of its own there, with `apt`, see that the version is 22.15 or later, and install ShlJS with `sudo`, since the global folder of npm (`/usr/local`) belongs to root:

```sh
sudo apt install nodejs npm
node --version
sudo npm install -g @shima3/shljs
```

The `nodejs` of `apt` is 22.22 on Ubuntu 26.04 but 18 on Ubuntu 24.04. If it is older than 22.15, install Node.js as [nodejs.org](https://nodejs.org/en/download) says for Linux instead, with nvm for one; with nvm, npm installs under your home folder, so run `npm install -g @shima3/shljs` without `sudo`.

Keep your files under your home folder in Ubuntu (`~/`): files on the drives of Windows (`/mnt/c/...`) are slow to reach from WSL. To work with the files and programs of Windows from PowerShell, run ShlJS on Windows itself, with the commands of Git Bash in the `PATH` (docs/REFERENCE.md, 16).

To work on ShlJS, or to run the newest code, clone it and install it with npm:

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

Job control (Ctrl-Z, `jobs`, `fg`, `bg`) on macOS and Linux needs the helper. If `npm install` could not build it (no cargo), the interactive mode says so at the start: install cargo and run `npm run build-helper` in the folder it names (docs/REFERENCE.md, 15). On macOS it also joins external commands in a pipeline by OS pipes; without it, `yes` in `yes | head` fails now and then. On Windows, run ShlJS with the commands of Git Bash in the `PATH` (docs/REFERENCE.md, 16).

## Documentation

[docs/REFERENCE.md](docs/REFERENCE.md) describes ShlJS as it is made:

- command lines, commands, command functions and data streams (1–4);
- words, redirections, pipelines and failures (5–9);
- the built-in commands, `await`, scripts and the interactive mode (10–12);
- the names of commands and aliases, the rc file and the settings, job control and the helper (13–15);
- Windows (16);
- the browser runtime and its server (17);
- the editors and the benchmarks (18, 19).

The plan, the design and the reasons are in [docs/PLAN-ja.md](docs/PLAN-ja.md) (Japanese).

## License

MIT License. See [LICENSE](LICENSE).
