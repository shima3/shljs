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

Stage 4 runs pipelines (`|`) of external commands and command functions, with redirections (`<`, `>`, `>>`, `<$`, `>$`, `2>`, `2>&1`), lists of them (`&&`, `||`, `;`, `&` at the end), and the built-in commands `cd`, `export`, `exit` and `wait`. It needs Node.js 22.15 or later and the package acorn (`npm install`):

```
bin/shljs.js script.shljs [ARG ...]
bin/shljs.js --emit script.shljs     # print the JavaScript it becomes
npm test
```

Until stage 5, read a data stream with `for await` (in a command function too: `for await (const x of input)`), write `await out.put(x)` in a command function that writes much, and a function that has a command line must be written `async` (an arrow function given to `forEach` too), or Node.js reports a syntax error. On Windows, commands of Git Bash (MSYS) such as `printf` and `sh` parse their command line again, so `*`, quotes and `\` in arguments may not reach them as written (docs/PLAN-ja.md, 6).

## License

MIT License. See [LICENSE](LICENSE).
