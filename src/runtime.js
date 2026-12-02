// The runtime of shljs: what the transpiled code calls. docs/PLAN-ja.md 3 and
// 4.3. Stage 1: one external command, its arguments and its exit status.

import { spawn } from "node:child_process";
import { constants } from "node:os";

// The error of a command that failed (PLAN 3.8). `||` and `&&` will catch
// this class only.
export class ShellError extends Error {
  constructor(message, { status, signal = null, command, file, line }) {
    super(message);
    this.name = "ShellError";
    this.status = status;
    this.signal = signal;
    this.command = command;
    this.file = file;
    this.line = line;
  }
}

// The value of a `${...}` word, to tell it from a literal word.
class Value {
  constructor(value) { this.value = value; }
}
export const v = (value) => new Value(value);

// The arguments for an external command: the value of `${...}` becomes a
// string, and an array becomes one argument for each element (PLAN 3.5).
function externalArgs(words) {
  const args = [];
  for (const w of words) {
    if (!(w instanceof Value)) args.push(w);
    else if (Array.isArray(w.value)) for (const x of w.value) args.push(String(x));
    else args.push(String(w.value));
  }
  return args;
}

// Runs a command line: words are strings (literal words and template
// literals) and Values (`${...}`).
export async function run(file, line, words) {
  let name;
  const first = words[0];
  if (first instanceof Value) {
    if (typeof first.value === "string") name = first.value;
    else if (typeof first.value === "function") {
      throw new TypeError(`${file}:${line}: command functions are not supported yet (stage 3)`);
    } else {
      throw new TypeError(`${file}:${line}: the command \${...} is ${describe(first.value)}, not a string or a command function`);
    }
  } else {
    name = first;
  }
  const args = externalArgs(words.slice(1));
  const command = [name, ...args];
  const where = { command, file, line };

  // Ctrl-C goes to the command, which is in the same process group; shljs
  // waits for it to end instead of ending at once (PLAN 3.9).
  const onInt = () => {};
  process.on("SIGINT", onInt);
  try {
    const { code, signal, error } = await new Promise((resolve) => {
      const child = spawn(name, args, { stdio: "inherit" });
      child.on("error", (error) => resolve({ error }));
      child.on("exit", (code, signal) => resolve({ code, signal }));
    });
    if (error) {
      if (error.code === "ENOENT") throw new ShellError(`${name}: command not found`, { status: 127, ...where });
      if (error.code === "EACCES") throw new ShellError(`${name}: permission denied`, { status: 126, ...where });
      throw new ShellError(`${name}: ${error.message}`, { status: 126, ...where });
    }
    if (signal) {
      const status = 128 + (constants.signals[signal] ?? 0);
      throw new ShellError(`${name}: killed by ${signal}`, { status, signal, ...where });
    }
    if (code !== 0) throw new ShellError(`${name}: exit status ${code}`, { status: code, ...where });
  } finally {
    process.off("SIGINT", onInt);
  }
}

function describe(x) {
  if (x === null) return "null";
  if (Array.isArray(x)) return "an array";
  return typeof x === "object" ? "an object" : `a ${typeof x}`;
}
