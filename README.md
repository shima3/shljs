# shljs

shljs (Shell-like JavaScript) is JavaScript with shell command lines. A line that begins with `$ ` (after any indentation) at the start of a statement runs a command:

```js
command function upper(args, input, out) {
  for (const x of input) out.put(x.toUpperCase());
}

for (const f of ["a.txt", "b.txt"]) {
  $ wc -l ${f} >> counts.txt
}
$ ls | ${upper} >$ names
```

A script gets the classes of the runtime with `import { DataStream, ShellError } from "shljs"`.

- External commands and command functions (written in JavaScript) join in the same pipeline. JavaScript values flow between command functions as they are; they become lines only at the boundary with an external command.
- `>$ name` puts the output into a data stream in a variable, without waiting for the command to end.
- A failed command throws an exception that carries the exit status.
- It has an interactive mode with job control.

shljs is a transpiler to Node.js JavaScript, with a helper written in Rust for job control. It is in the planning stage: the specification and design are in [docs/PLAN-ja.md](docs/PLAN-ja.md) (Japanese).

## Running

Stage 7 runs pipelines (`|`) of external commands and command functions, with redirections (`<`, `>`, `>>`, `<$`, `>$`, `2>`, `2>&1`), lists of them (`&&`, `||`, `;`, `&` at the end), and the built-in commands `cd`, `export`, `exit`, `wait`, `jobs`, `fg` and `bg`. A function that has a command line becomes `async`, and its calls in the same file get `await` (docs/PLAN-ja.md, 5.5). It needs Node.js 22.15 or later and the package acorn (`npm install`):

```
bin/shljs.js script.shljs [ARG ...]
bin/shljs.js --emit script.shljs     # print the JavaScript it becomes
bin/shljs.js                         # the interactive mode (JavaScript)
bin/shljs.js --sh                    # the interactive mode (shell)
npm test
```

In the interactive mode, a line of `$` alone switches between JavaScript (prompt `> `) and the shell (prompt `$ `, where a command line needs no `$ `).

Job control (Ctrl-Z, `jobs`, `fg`, `bg`) works in the interactive mode from a terminal, on macOS (and Linux, not tried yet: the rest of shljs passes its tests on Linux, docs/PLAN-ja.md 5.10), with the helper built (it needs Rust's cargo, and builds on macOS and Linux only):

```sh
npm run build-helper
```

Outside a command function, read a data stream with `for await`. Write `await out.put(x)` in a command function that writes much. A function given to `forEach` or `setTimeout` that runs commands is not waited for (shljs warns about it): use `for ... of` instead. Calls of methods (`obj.m()`) and of functions from other files do not get `await`: write it. On Windows (docs/PLAN-ja.md, 5.8 and 6), shljs runs commands with `noglob` added to `MSYS`, so that commands of Git Bash (MSYS) such as `printf` and `sh` do not expand `*` or `{a,b}` in their arguments; they still parse quotes and `\` in their command line again, so those may not reach them as written. Output put into a data stream is read as UTF-8, or else in the code page of the console (Shift_JIS for 932). `cd` takes paths of Git Bash (`/c/Users`). A command function that reads the console ends its input at a line of Ctrl-D or Ctrl-Z alone (Enter after it); an external command that reads the console ends as that command does (Node.js does not end on Ctrl-Z). There are no signals and no job control.

## Editors

`editors/` has syntax colouring for shljs files (`*.shljs`, and scripts that begin with `#!...shljs`): command lines are coloured as in a shell, the rest as JavaScript (docs/PLAN-ja.md, 5.9).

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
