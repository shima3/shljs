// The runtime of shljs: what the transpiled code calls. docs/PLAN-ja.md 3 and
// 4.3. Stage 2: one external command, its arguments, its redirections and
// its exit status, and data streams.

import { spawn } from "node:child_process";
import { closeSync, openSync } from "node:fs";
import { constants } from "node:os";
import { StringDecoder } from "node:string_decoder";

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

// What `put` throws when the reader of a data stream has stopped reading
// (PLAN 3.4). The writer stops; this is not a failure (PLAN 3.8).
export class ReaderStopped extends Error {
  constructor() {
    super("the reader of the data stream stopped reading");
    this.name = "ReaderStopped";
  }
}

// A data stream: an iterable queue (PLAN 3.4). put adds a value, close ends
// it; once closed, nothing can be added. Read it with `for await`. A reader
// that stops early (break) stops the writer. close(error) makes the reader
// throw error after the last value: so a command after `>$` reports its
// failure where its output is read to the end (PLAN 3.6).
export class DataStream {
  #queue = [];
  #closed = false;
  #error = null;
  #waiters = [];
  #stopped = false;
  #onStop = [];

  get closed() { return this.#closed; }
  get stopped() { return this.#stopped; }

  put(value) {
    if (this.#stopped) throw new ReaderStopped();
    if (this.#closed) throw new Error("put on a closed data stream");
    this.#queue.push(value);
    this.#wake();
  }

  close(error = null) {
    if (this.#closed) return;
    this.#closed = true;
    this.#error = error;
    this.#wake();
  }

  // Calls f when the reader stops early.
  onStop(f) {
    if (this.#stopped) f();
    else this.#onStop.push(f);
  }

  #wake() {
    const ws = this.#waiters;
    this.#waiters = [];
    for (const w of ws) w();
  }

  #stop() {
    if (this.#stopped) return;
    this.#stopped = true;
    this.#queue = [];
    const fs = this.#onStop;
    this.#onStop = [];
    for (const f of fs) f();
  }

  async *[Symbol.asyncIterator]() {
    let done = false;
    try {
      for (;;) {
        if (this.#queue.length > 0) { yield this.#queue.shift(); continue; }
        if (this.#closed) {
          done = true;
          const e = this.#error;
          this.#error = null;
          if (e) throw e;
          return;
        }
        await new Promise((resolve) => this.#waiters.push(resolve));
      }
    } finally {
      if (!done) this.#stop();
    }
  }
}

// The value of a `${...}` word, to tell it from a literal word.
class Value {
  constructor(value) { this.value = value; }
}
export const v = (value) => new Value(value);

const isIterable = (x) => x != null && typeof x !== "string" &&
  (typeof x[Symbol.iterator] === "function" || typeof x[Symbol.asyncIterator] === "function");

function describe(x) {
  if (x === null) return "null";
  if (Array.isArray(x)) return "an array";
  return typeof x === "object" ? "an object" : `a ${typeof x}`;
}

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

// Opens a file for a redirection, or throws a ShellError as bash would say.
function openFile(path, flags, where) {
  try {
    return openSync(path, flags);
  } catch (e) {
    const why = { ENOENT: "No such file or directory", EACCES: "Permission denied", EISDIR: "Is a directory" }[e.code] ?? e.message;
    throw new ShellError(`${path}: ${why}`, { status: 1, ...where });
  }
}

// Works out the command and its redirections, opening the files, before the
// command starts. Returns what execute needs.
function prepare(file, line, words, redirs, capture) {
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
  const where = { command: [name, ...args], file, line };
  const fds = [];
  // Each of in, out and err: "inherit", {fd}, {source} (an iterable) or
  // {sink} (a data stream).
  const io = { 0: "inherit", 1: "inherit", 2: "inherit" };
  const bad = (msg) => new TypeError(`${file}:${line}: ${msg}`);
  try {
    for (const r of redirs) {
      const t = r.target instanceof Value ? r.target.value : r.target;
      const literal = !(r.target instanceof Value);
      if (r.op === "<" || r.op === "<$") {
        if (typeof t === "string") {
          if (r.op === "<$") throw bad(`'<$' needs an iterable that is not a string; for a file, write < \${...}`);
          fds.push(openFile(t, "r", where));
          io[0] = { fd: fds.at(-1) };
        } else if (isIterable(t)) {
          io[0] = { source: t };
        } else {
          throw bad(`'${r.op}' needs ${r.op === "<" ? "a file name or " : ""}an iterable, not ${describe(t)}`);
        }
      } else if (r.op === ">" || r.op === ">>") {
        if (typeof t === "string") {
          fds.push(openFile(t, r.op === ">" ? "w" : "a", where));
          io[r.fd] = { fd: fds.at(-1) };
        } else if (t instanceof DataStream && r.op === ">" && !literal) {
          io[r.fd] = { sink: t };
        } else if (t instanceof DataStream) {
          throw bad("'>>' cannot add to a data stream; '>' adds to it without closing it");
        } else {
          throw bad(`'${r.op}' needs a file name${r.op === ">" ? " or a data stream" : ""}, not ${describe(t)}`);
        }
      } else if (r.op === ">$") {
        io[1] = { sink: capture };
      } else if (r.op === ">&") {
        io[2] = io[1] === "inherit" ? { fd: 1 } : io[1];
      }
    }
  } catch (e) {
    for (const fd of fds) closeSync(fd);
    throw e;
  }
  return { name, args, io, fds, where };
}

// Writes the values of source to a pipe, one line each: a string as it is,
// another value made a string (PLAN 3.7). Stops when the pipe closes.
async function feed(pipe, source) {
  let open = true;
  const ended = new Promise((resolve) => {
    pipe.on("error", () => { open = false; resolve(); });
    pipe.on("close", () => { open = false; resolve(); });
  });
  try {
    for await (const x of source) {
      if (!open) break;
      const text = `${typeof x === "string" ? x : String(x)}\n`;
      if (!pipe.write(text)) {
        await Promise.race([new Promise((resolve) => pipe.once("drain", resolve)), ended]);
      }
    }
  } finally {
    if (open) pipe.end();
  }
}

// Puts the lines of a pipe into a data stream, without the newline at their
// end (PLAN 3.7). If the reader of the stream stops, closes the pipe, so that
// the command gets SIGPIPE when it writes again.
function drain(pipe, sink) {
  return new Promise((resolve) => {
    const decoder = new StringDecoder("utf8");
    let rest = "";
    let stopped = false;
    const stop = () => { stopped = true; pipe.destroy(); resolve("stopped"); };
    sink.onStop(stop);
    const put = (line) => {
      if (stopped) return;
      try {
        sink.put(line.endsWith("\r") ? line.slice(0, -1) : line);
      } catch {
        // The reader stopped, or the stream was closed: stop writing.
        stop();
      }
    };
    pipe.on("data", (chunk) => {
      const lines = (rest + decoder.write(chunk)).split("\n");
      rest = lines.pop();
      for (const l of lines) put(l);
    });
    pipe.on("end", () => {
      rest += decoder.end();
      if (rest !== "") put(rest);
      resolve();
    });
    pipe.on("error", () => resolve());
  });
}

async function execute({ name, args, io, fds, where }) {
  const stdio = [0, 1, 2].map((k) => {
    const x = io[k];
    if (x === "inherit") return "inherit";
    if (x.fd !== undefined) return x.fd;
    return "pipe";
  });
  // Ctrl-C goes to the command, which is in the same process group; shljs
  // waits for it to end instead of ending at once (PLAN 3.9).
  const onInt = () => {};
  process.on("SIGINT", onInt);
  try {
    let child;
    try {
      child = spawn(name, args, { stdio });
    } finally {
      for (const fd of fds) closeSync(fd);
    }
    const exited = new Promise((resolve) => {
      child.on("error", (error) => resolve({ error }));
      child.on("close", (code, signal) => resolve({ code, signal }));
    });
    const work = [];
    let inputError = null;
    if (io[0].source) {
      work.push(feed(child.stdin, io[0].source).catch((e) => { inputError = e; child.stdin.destroy(); }));
    }
    if (io[1].sink) work.push(drain(child.stdout, io[1].sink));
    if (io[2].sink) work.push(drain(child.stderr, io[2].sink));
    const { code, signal, error } = await exited;
    // A command whose reader stopped reading ends as it can (by SIGPIPE, or
    // by an error when it writes): that is not a failure (PLAN 3.8).
    const readerStopped = (await Promise.all(work)).includes("stopped");
    if (error) {
      if (error.code === "ENOENT") throw new ShellError(`${name}: command not found`, { status: 127, ...where });
      if (error.code === "EACCES") throw new ShellError(`${name}: permission denied`, { status: 126, ...where });
      throw new ShellError(`${name}: ${error.message}`, { status: 126, ...where });
    }
    if (inputError) throw inputError;
    // A command stopped by SIGPIPE is not a failure (PLAN 3.8).
    if (readerStopped) return;
    if (signal && signal !== "SIGPIPE") {
      const status = 128 + (constants.signals[signal] ?? 0);
      throw new ShellError(`${name}: killed by ${signal}`, { status, signal, ...where });
    }
    if (code !== 0 && code !== null) throw new ShellError(`${name}: exit status ${code}`, { status: code, ...where });
  } finally {
    process.off("SIGINT", onInt);
  }
}

// Runs a command line and waits for it: words are strings (literal words and
// template literals) and Values (`${...}`); redirs are {fd, op, target}.
export async function run(file, line, words, redirs = []) {
  await execute(prepare(file, line, words, redirs, null));
}

// Runs a command line whose output goes into a new data stream (`>$ name`),
// and returns the stream at once, without waiting for the command. The
// stream is closed when the command ends; if it failed, the reader gets the
// error after the last line (PLAN 3.6).
export function capture(file, line, words, redirs) {
  const s = new DataStream();
  const prep = prepare(file, line, words, redirs, s);
  execute(prep).then(() => s.close(), (e) => s.close(e));
  return s;
}
