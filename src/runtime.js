// The runtime of shljs: what the transpiled code calls. docs/PLAN-ja.md 3 and
// 4.3. Stage 4: pipelines of external commands and command functions, their
// redirections and exit status, data streams, lists of pipelines (&&, ||, ;,
// &) and the built-in commands cd, export, exit and wait.

import { AsyncLocalStorage } from "node:async_hooks";
import { spawn, spawnSync } from "node:child_process";
import { accessSync, closeSync, constants as fsConstants, createReadStream, createWriteStream, existsSync, mkdtempSync, open, openSync, readdirSync, readFileSync, realpathSync, rmdirSync, rmSync, statSync, unlinkSync, writeFileSync, writeSync } from "node:fs";
import { constants, homedir, tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { connect, Socket } from "node:net";
import { Readable } from "node:stream";
import { loadBrush } from "./brush.js";
import { findHelper } from "./helper.js";
import { escape as escapePattern } from "./pattern.js";

// The version of this ShlJS, as `shljs --version` prints it (PLAN 5.39):
// package.json alone has it (PLAN 5.17).
export const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

// The greeting of the interactive mode, which the standard rc file calls
// with shljs.mode (PLAN 5.40); only when both stdin and stdout are terminals.
export function greet(mode) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) return;
  const lines = [
    `Welcome to ShlJS ${version}.`,
    `A line of $ alone switches between JavaScript and ${mode === "brush" ? "brush" : "shell"} modes.`,
  ];
  if (mode === "js") lines.push("It is in JavaScript mode now.");
  else if (mode === "sh") lines.push("It is in shell mode now.");
  else if (mode === "brush") lines.push("It is in brush mode now.");
  lines.push(`Documentation: https://github.com/shima3/shljs/blob/v${version}/docs/REFERENCE.md`);
  process.stdout.write(lines.join("\n") + "\n");
}

// env is process.env, a global name for scripts (PLAN 3.5): `${env.HOME}`
// reads a variable, and `env.NAME = "x"` passes it to later commands. A
// name env that a script declares hides it.
if (!("env" in globalThis)) globalThis.env = process.env;

// The error of a command that failed (PLAN 3.8). `||` and `&&` will catch
// this class only. In a pipeline, statuses has the status of each command.
export class ShellError extends Error {
  constructor(message, { status, signal = null, command, file, line, statuses = [status] }) {
    super(message);
    this.name = "ShellError";
    this.status = status;
    this.signal = signal;
    this.command = command;
    this.file = file;
    this.line = line;
    this.statuses = statuses;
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

// What reading or writing a data stream of a pipeline throws after Ctrl-C
// (PLAN 3.9): a command function can only be stopped there.
export class Interrupted extends Error {
  constructor() {
    super("interrupted");
    this.name = "Interrupted";
  }
}

// A data stream: an iterable queue (PLAN 3.4). put adds a value, close ends
// it; once closed, nothing can be added. Read it with `for await`. A reader
// that stops early (break, or cancel) stops the writer. close(error) makes
// the reader throw error after the last value: so a command after `>$`
// reports its failure where its output is read to the end (PLAN 3.6).
export class DataStream {
  #queue = [];
  #closed = false;
  #error = null;
  #waiters = [];
  #stopped = false;
  #onStop = [];
  #interrupted = false;

  get closed() { return this.#closed; }
  get stopped() { return this.#stopped; }

  // Adds a value. Returns a promise that lets the other commands of the
  // pipeline run: a writer that goes on for long awaits it (`await
  // output.put(x)`), as JavaScript runs nothing else while a loop goes on
  // without await.
  put(value) {
    if (this.#interrupted) throw new Interrupted();
    if (this.#stopped) throw new ReaderStopped();
    if (this.#closed) throw new Error("put on a closed data stream");
    this.#queue.push(value);
    this.#wake();
    return new Promise((resolve) => setImmediate(resolve));
  }

  close(error = null) {
    if (this.#closed) return;
    this.#closed = true;
    this.#error = error;
    this.#wake();
  }

  // The reader stops reading: the values left are dropped, and put throws
  // ReaderStopped.
  cancel() {
    if (this.#stopped) return;
    this.#stopped = true;
    this.#queue = [];
    const fs = this.#onStop;
    this.#onStop = [];
    for (const f of fs) f();
    this.#wake();
  }

  // Ctrl-C: reading and writing throw Interrupted.
  interrupt() {
    this.#interrupted = true;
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

  async *[Symbol.asyncIterator]() {
    let done = false;
    try {
      for (;;) {
        if (this.#interrupted) throw new Interrupted();
        if (this.#stopped) { done = true; return; }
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
      if (!done) this.cancel();
    }
  }
}

// Command functions (`function$ f(args, input, output)`) carry this mark,
// which the transpiled code puts on them (PLAN 3.3).
const COMMAND = Symbol("shljs.command");
// (It returns nothing, so that the interactive mode does not show f.)
export function command(f) {
  f[COMMAND] = true;
}
// command(f) that gives f back, for a function$ that is an expression (PLAN
// 5.23) or a $ (...) => (5.32), which gets the name of where it stands. The
// transpiler calls it; "shljs" users have command().
export function commandValue(f, name) {
  f[COMMAND] = true;
  if (name !== undefined) Object.defineProperty(f, "name", { value: name, configurable: true });
  return f;
}
const isCommand = (f) => typeof f === "function" && f[COMMAND] === true;

// The value of a `${...}` word, to tell it from a literal word.
class Value {
  constructor(value) { this.value = value; }
}
export const v = (value) => new Value(value);

// `for (x of y)` at the top level and in a function written async becomes
// `for await (x of __shljs.each(y))` (PLAN 5.50): an async iterable (a data
// stream, a Readable) is read as it is; another iterable gives its values
// as they are, not waited for if they are promises, as for ... of does.
export function each(x) {
  if (x != null && typeof x[Symbol.asyncIterator] === "function") return x;
  if (x == null || typeof x[Symbol.iterator] !== "function") throw new TypeError(`${describe(x)} is not iterable`);
  return {
    [Symbol.asyncIterator]() {
      const it = x[Symbol.iterator]();
      return {
        next: () => Promise.resolve(it.next()),
        return: (value) => Promise.resolve(typeof it.return === "function" ? it.return(value) : { done: true, value }),
      };
    },
  };
}

// The working directory of a stage (PLAN 5.21): the commands of a pipeline
// of two or more, a list with `&`, and a command of `env -C` run with one
// of their own, which cd changes instead of the working directory of the
// process. It goes away when they end, as the cd of a subshell of bash.
// The external commands that they start run there (with PWD), and the files
// of their redirections are found from there; JavaScript's fs and
// process.cwd() are not, so cwd() tells it.
const cwdStore = new AsyncLocalStorage();
export const cwd = () => cwdStore.getStore()?.dir ?? process.cwd();
// The directory where the files of redirections are found.
const inStage = (path) => (cwdStore.getStore() ? resolve(cwd(), path) : path);

// The AbortSignal that stops the commands that start in a call of
// stoppable() (PLAN 5.27): the external commands get SIGTERM (on Windows,
// they end), and the command functions stop where they read or write, as on
// Ctrl-C. The commands run without the helper, which would leave them
// running when it ended.
const stopStore = new AsyncLocalStorage();
export const stoppable = (signal, fn) => stopStore.run(signal, fn);

// Stops a command and the commands that it started (S9's review,
// shima3/shljs#69): on Unix its process group, by SIGTERM. On Windows, a
// program of MSYS by the kill of MSYS, to its process group: the Windows
// parent of a program that an MSYS program starts is a process that has
// ended (fork and exec), so taskkill /T does not find it. Another program
// by taskkill /T /F, which ends the tree of its processes.
// True if it found the command to stop.
function stopTree(child) {
  if (child.pid === undefined || child.exitCode !== null || child.signalCode !== null) return false;
  try {
    if (!windows) process.kill(-child.pid, "SIGTERM");
    else if (!stopMsys(child.pid)) return spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true }).status === 0;
    return true;
  } catch {
    return child.kill("SIGTERM");
  }
}

// The folder of the ps and kill of MSYS (Git Bash's usr/bin) in PATH, or
// null; not another kill that PATH may have.
let msysBin;
const msysBinDir = () => {
  if (msysBin === undefined) {
    const has = (d, f) => { try { accessSync(join(d, f)); return true; } catch { return false; } };
    msysBin = (process.env.PATH ?? process.env.Path ?? "").split(delimiter).find((d) => d && has(d, "msys-2.0.dll") && has(d, "ps.exe") && has(d, "kill.exe")) ?? null;
  }
  return msysBin;
};

// Sends SIGTERM to the process group of the MSYS process whose Windows
// process is winpid, which leads its group (setsid of detached is not
// there, but a process that node starts is one). False if it is no MSYS
// process. ps tells "PID PPID PGID WINPID ...", after a letter of state on
// some lines.
function stopMsys(winpid) {
  const bin = msysBinDir();
  if (!bin) return false;
  const ps = spawnSync(join(bin, "ps.exe"), [], { encoding: "utf8", windowsHide: true });
  for (const l of (ps.stdout ?? "").split("\n")) {
    const w = l.trim().split(/\s+/);
    if (w.length > 0 && !/^\d+$/.test(w[0])) w.shift();
    if (w[3] !== String(winpid)) continue;
    // Its group, if it leads one; else only itself, not the group of
    // another (as of the shell that started the server).
    const kill = spawnSync(join(bin, "kill.exe"), ["-TERM", "--", w[2] === w[0] ? `-${w[0]}` : w[0]], { stdio: "ignore", windowsHide: true });
    return kill.status === 0;
  }
  return false;
}

// A bare first word that names a command function in scope, or a name of
// `import command` (PLAN 5.20): fn is called, unless an alias of that name
// replaces the word.
class Named {
  constructor(name, fn) { this.name = name; this.fn = fn; }
}
export const named = (name, fn) => new Named(name, fn);

// A bare first word that no name in scope declares, where namespaces of
// `import command * as` are seen (PLAN 5.20): the first command function of
// that name in spaces is called, unless an alias replaces the word; with
// none, it is an external command.
class Lookup {
  constructor(name, spaces) { this.name = name; this.spaces = spaces; }
}
export const lookup = (name, spaces) => new Lookup(name, spaces);

const isIterable = (x) => x != null && typeof x !== "string" &&
  (typeof x[Symbol.iterator] === "function" || typeof x[Symbol.asyncIterator] === "function");

// A readable or writable stream of Node.js (PLAN 5.36): given to < or >,
// it takes or gives bytes. A data stream of ShlJS is neither.
const isReadable = (x) => x != null && !(x instanceof DataStream) && typeof x.pipe === "function" && typeof x.read === "function" && typeof x.on === "function";
const isWritable = (x) => x != null && !(x instanceof DataStream) && typeof x.write === "function" && typeof x.end === "function" && typeof x.on === "function";

function describe(x) {
  if (x === null) return "null";
  if (Array.isArray(x)) return "an array";
  return typeof x === "object" ? "an object" : `a ${typeof x}`;
}

// A value as a line for an external command or a terminal (PLAN 3.7).
const asLine = (x) => `${typeof x === "string" ? x : String(x)}\n`;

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
// Without blocking (PLAN 5.36): a FIFO waits for its other end in a thread
// of node:fs, not in the whole process. The callback API gives a plain fd,
// which a FileHandle of fs/promises would close again when collected.
async function openFile(path, flags, where) {
  try {
    return await new Promise((resolve, reject) => open(inStage(path), flags, (e, fd) => (e ? reject(e) : resolve(fd))));
  } catch (e) {
    const why = { ENOENT: "No such file or directory", EACCES: "Permission denied", EISDIR: "Is a directory" }[e.code] ?? e.message;
    throw new ShellError(`${path}: ${why}`, { status: 1, ...where });
  }
}

// The pipe to the next command of a pipeline, in io before it is known.
const NEXT = { next: true };

// Works out one command of a pipeline and its redirections. The files to
// open go into opens, as [io entry, path, flags, where]; prepare() opens
// them and sets the fd of each entry.
function prepareStage(file, line, words, redirs, capture, last, opens) {
  if (words[0] instanceof Builtin && words[0].name === "env") return prepareEnv(file, line, words.slice(1), redirs, capture, last, opens);
  // A command function called by its name: an alias of the name comes first.
  if (words[0] instanceof Named) {
    const { name, fn } = words[0];
    if (aliases.has(name)) words = [name, ...words.slice(1)];
    else if (isCommand(fn)) words = [new Value(fn), ...words.slice(1)];
    else throw new TypeError(`${file}:${line}: ${name} is ${typeof fn === "function" ? "a function that is not a command function" : describe(fn)}; import command takes command functions (define them with function$, or mark them with command() from "shljs")`);
  } else if (words[0] instanceof Lookup) {
    const { name, spaces } = words[0];
    const fn = aliases.has(name) ? undefined : spaces.map((ns) => ns[name]).find(isCommand);
    words = [fn ? new Value(fn) : name, ...words.slice(1)];
  }
  // An alias replaces a bare first word, and so does the alias that it
  // begins with, but not the same name twice (PLAN 5.18).
  for (const seen = new Set(); typeof words[0] === "string" && aliases.has(words[0]) && !seen.has(words[0]);) {
    seen.add(words[0]);
    words = [...aliases.get(words[0]).words, ...words.slice(1)];
  }
  const first = words[0];
  let name;
  let fn = null;
  if (first instanceof Builtin) {
    // A built-in in a pipeline or with a redirection (only those that the
    // transpiler lets through, which show something): a command function
    // that writes what it shows to its output (PLAN 5.21).
    const rest = words.slice(1);
    name = first.name;
    fn = async (args, input, output) => {
      await runBuiltin(file, line, first, rest, async (text) => {
        for (const l of text.replace(/\n$/, "").split("\n")) await output.put(l);
      });
    };
    words = [first];
  } else if (first instanceof Value) {
    if (typeof first.value === "string") name = first.value;
    else if (isCommand(first.value)) { fn = first.value; name = fn.name || "(command function)"; }
    else if (typeof first.value === "function") {
      throw new TypeError(`${file}:${line}: ${first.value.name || "the function"} is not a command function; define it with function$, or mark it with command() from "shljs"`);
    } else {
      throw new TypeError(`${file}:${line}: the command \${...} is ${describe(first.value)}, not a string or a command function`);
    }
  } else {
    name = first;
  }
  // A command function gets the values of its arguments as they are (PLAN
  // 3.5); an external command gets strings.
  const args = fn ? words.slice(1).map((w) => (w instanceof Value ? w.value : w)) : externalArgs(words.slice(1));
  const where = { command: [name, ...(fn ? [] : args)], file, line };
  // Each of in, out and err: "inherit", {fd}, {source} (an iterable),
  // {sink, close} (a data stream) or NEXT.
  const io = { 0: "inherit", 1: last ? "inherit" : NEXT, 2: "inherit" };
  const bad = (msg) => new TypeError(`${file}:${line}: ${msg}`);
  // `NAME=value` before the command (PLAN 5.12), as {op: "env", name,
  // target} in redirs.
  let env = null;
  for (const r of redirs) {
    const t = r.target instanceof Value ? r.target.value : r.target;
    if (r.op === "env") {
      if (fn) throw bad(`NAME=value works only for an external command; ${name} is a command function`);
      (env ??= {})[r.name] = String(t);
      continue;
    }
    if (fn && r.fd === 2) throw bad(`'2${r.op}' works only for an external command; ${name} is a command function`);
    if (r.op === "<" || r.op === "<$") {
      if (typeof t === "string") {
        if (r.op === "<$") throw bad(`'<$' needs an iterable that is not a string; for a file, write < \${...}`);
        io[0] = { fd: null };
        opens.push([io[0], t, "r", where]);
      } else if (r.op === "<" && isReadable(t)) {
        io[0] = { readable: t };
      } else if (isIterable(t)) {
        io[0] = { source: t };
      } else {
        throw bad(`'${r.op}' needs ${r.op === "<" ? "a file name or " : ""}an iterable, not ${describe(t)}`);
      }
    } else if (r.op === ">" || r.op === ">>") {
      if (typeof t === "string") {
        // On Windows an external command gets a pipe instead (startExternal).
        io[r.fd] = windows && r.op === ">>" ? { fd: null, append: true } : { fd: null };
        opens.push([io[r.fd], t, r.op === ">" ? "w" : "a", where]);
      } else if (t instanceof DataStream && r.op === ">") {
        io[r.fd] = { sink: t, close: false };
      } else if (t instanceof DataStream) {
        throw bad("'>>' cannot add to a data stream; '>' adds to it without closing it");
      } else if (isWritable(t) && r.op === ">" && r.fd === 1) {
        io[1] = { writable: t };
      } else if (isWritable(t)) {
        throw bad(`'${r.fd === 2 ? "2" : ""}${r.op}' cannot write to a writable stream; '>' sends the standard output to it`);
      } else {
        throw bad(`'${r.op}' needs a file name${r.op === ">" ? ", a data stream or a writable stream" : ""}, not ${describe(t)}`);
      }
    } else if (r.op === ">$") {
      // capture() or background() closes it when the pipeline ends.
      io[1] = { sink: capture, close: false };
    } else if (r.op === ">&") {
      io[2] = io[1] === "inherit" ? { fd: 1 } : io[1];
    }
  }
  return { name, args, fn, io, where, env };
}

// The built-in env (PLAN 5.21): words are its options (-i, -u NAME,
// -C DIR), NAME=value as Assigns, then the command and its arguments, as
// the transpiler checked them. Without a command, it shows the environment.
function prepareEnv(file, line, words, redirs, capture, last, opens) {
  const ops = { clear: false, unset: [], set: {}, dir: null };
  const text = (w) => String(w instanceof Value ? w.value : w);
  let k = 0;
  for (; k < words.length; k++) {
    const w = words[k];
    if (w === "-i") ops.clear = true;
    else if (w === "-u") ops.unset.push(text(words[++k]));
    else if (w === "-C") ops.dir = text(words[++k]);
    else if (w instanceof Assign) ops.set[w.name] = String(w.value);
    else break;
  }
  const where = { command: ["env"], file, line };
  if (k === words.length) {
    if (ops.dir !== null) throw new ShellError("env: -C needs a command", { status: 125, ...where });
    const show = async (args, input, output) => {
      // In a stage of its own, PWD is its directory, as its commands get it
      // (M4's review, shima3/shljs#50).
      const here = cwdStore.getStore() ? cwd() : null;
      for (const [n, value] of Object.entries(childEnv({ clear: ops.clear, unset: ops.unset, env: ops.set }, here))) await output.put(`${n}=${value}`);
    };
    Object.defineProperty(show, "name", { value: "env" });
    command(show);
    return prepareStage(file, line, [new Value(show)], redirs, capture, last, opens);
  }
  let dir = null;
  if (ops.dir !== null) {
    dir = resolve(cwd(), windowsPath(ops.dir));
    let why = null;
    try {
      if (!statSync(dir).isDirectory()) why = "Not a directory";
      else accessSync(dir, fsConstants.X_OK);
    } catch (e) {
      why = { ENOENT: "No such file or directory", ENOTDIR: "Not a directory", EACCES: "Permission denied" }[e.code] ?? e.message;
    }
    if (why) throw new ShellError(`env: cannot change directory to ${ops.dir}: ${why}`, { status: 125, ...where });
  }
  const stage = prepareStage(file, line, words.slice(k), redirs, capture, last, opens);
  const changes = ops.clear || ops.unset.length > 0 || Object.keys(ops.set).length > 0;
  if (stage.fn && changes) {
    throw new TypeError(`${file}:${line}: env NAME=value, -u and -i work only for an external command; ${stage.name} is a command function`);
  }
  if (dir !== null) stage.cwd = dir;
  if (Object.keys(ops.set).length > 0) stage.env = { ...stage.env, ...ops.set };
  if (ops.clear) stage.clear = true;
  if (ops.unset.length > 0) stage.unset = ops.unset;
  return stage;
}

// Works out a pipeline: stages are [words, redirs] each. Then opens the
// files, from left to right, before anything starts.
async function prepare(file, line, stages, capture) {
  const opens = [];
  const prepared = stages.map(([words, redirs], k) => prepareStage(file, line, words, redirs, capture, k === stages.length - 1, opens));
  const fds = [];
  try {
    for (const [entry, path, flags, where] of opens) {
      entry.fd = await openFile(path, flags, where);
      fds.push(entry.fd);
    }
  } catch (e) {
    for (const fd of fds) closeSync(fd);
    throw e;
  }
  return { stages: prepared, fds, file, line };
}

const END = Symbol("end");

// Writes the values of source to a pipe, one line each (PLAN 3.7). Stops
// when the pipe closes; a data stream it reads from is then cancelled, so
// that its writer stops.
async function feed(pipe, source) {
  const it = typeof source[Symbol.asyncIterator] === "function" ? source[Symbol.asyncIterator]() : source[Symbol.iterator]();
  let open = true;
  const ended = new Promise((resolve) => {
    pipe.on("error", () => { open = false; resolve(END); });
    pipe.on("close", () => { open = false; resolve(END); });
  });
  let finished = false;
  try {
    while (open) {
      const n = await Promise.race([it.next(), ended]);
      if (n === END) break;
      if (n.done) { finished = true; break; }
      if (!pipe.write(asLine(n.value))) {
        await Promise.race([new Promise((resolve) => pipe.once("drain", resolve)), ended]);
      }
    }
  } finally {
    if (open) pipe.end();
    if (!finished) {
      if (source instanceof DataStream) source.cancel();
      else Promise.resolve(it.return?.()).catch(() => {});
    }
  }
}

// Puts the lines of a pipe into a data stream, without the newline at their
// end (PLAN 3.7). If the reader of the stream stops, closes the pipe, so that
// the command gets SIGPIPE when it writes again. Resolves to "stopped" then.
// With cut (not on Windows), the pipe is not closed: its rest is read and
// dropped, and cut() stops the command with SIGPIPE, which so is not told
// "Connection reset by peer" (a socket on Linux; PLAN 5.48).
function drain(pipe, sink, onStopped = () => {}, cut = null) {
  return new Promise((resolve) => {
    // The bytes after the last newline. The whole lines of a chunk are
    // decoded at once as UTF-8; only if that fails is each line decoded by
    // itself, so that a line in the code page of Windows can be told from
    // UTF-8 (shima3/shljs#8: decoding each line made drain 27% slower).
    let rest = Buffer.alloc(0);
    let stopped = false;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      onStopped();
      if (cut && !windows) {
        pipe.removeAllListeners("data");
        pipe.on("data", () => {});
        pipe.resume();
        cut();
      } else pipe.destroy();
      resolve("stopped");
    };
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
      // rest has no newline: only the new chunk is searched, so that a long
      // line in many chunks is not searched again and again (shima3/shljs#8).
      const k = chunk.lastIndexOf(10);
      const buf = rest.length > 0 ? Buffer.concat([rest, chunk]) : chunk;
      if (k < 0) { rest = buf; return; }
      const last = buf.length - chunk.length + k;
      const whole = buf.subarray(0, last);
      rest = buf.subarray(last + 1);
      let text = null;
      try {
        text = utf8.decode(whole);
      } catch {
        // Not all UTF-8: decode line by line below.
      }
      if (text !== null) {
        for (const l of text.split("\n")) put(l);
        return;
      }
      let start = 0;
      for (let nl = whole.indexOf(10); nl >= 0; nl = whole.indexOf(10, start)) {
        put(decodeLine(whole.subarray(start, nl)));
        start = nl + 1;
      }
      put(decodeLine(whole.subarray(start)));
    });
    pipe.on("end", () => {
      if (rest.length > 0) put(decodeLine(rest));
      resolve();
    });
    pipe.on("error", () => resolve());
  });
}

// The lines of a readable stream (a file, or the standard input), as an async
// iterable, without their newlines. The console of Windows does not end the
// input of Node.js on Ctrl-Z (PLAN 5.8): from a terminal there, a line of
// Ctrl-D (\x04) or Ctrl-Z (\x1a) alone ends it.
async function* lines(readable) {
  const rl = createInterface({ input: readable, crlfDelay: Infinity });
  const eof = windows && readable.isTTY ? (l) => l === "\x04" || l === "\x1a" : () => false;
  try {
    for await (const l of rl) {
      if (eof(l)) break;
      yield l;
    }
  } finally {
    rl.close();
  }
}

// Writes the values of a data stream to a writable stream (a file, or the
// standard output), one line each.
async function write(stream, writable) {
  try {
    for await (const x of stream) {
      if (writable.destroyed) break;
      if (!writable.write(asLine(x))) {
        await new Promise((resolve) => {
          const done = () => { writable.off("drain", done); writable.off("close", done); resolve(); };
          writable.on("drain", done);
          writable.on("close", done);
        });
      }
    }
  } catch (e) {
    if (!(e instanceof Interrupted)) throw e;
  }
}

// Sends the bytes of a pipe to a writable stream of Node.js, at its pace,
// without ending it (PLAN 5.36). Ends when the pipe ends, or when the
// stream closes: then the rest is read and dropped until execute() has
// stopped the command, which is so not told "Connection reset by peer" (a
// socket on Linux). A paused pipe kept a command of Git Bash from ending
// on Windows (S9's review, shima3/shljs#105).
function sendBytes(pipe, writable) {
  return new Promise((resolve) => {
    const gone = () => {
      pipe.removeAllListeners("data");
      pipe.on("data", () => {});
      pipe.resume();
      resolve();
    };
    if (writable.destroyed) return gone();
    writable.once("close", gone);
    pipe.on("data", (bytes) => {
      if (writable.destroyed) return gone();
      if (!writable.write(bytes)) {
        pipe.pause();
        writable.once("drain", () => pipe.resume());
      }
    });
    const done = () => { writable.off("close", gone); resolve(); };
    pipe.on("end", done);
    pipe.on("close", done);
    pipe.on("error", done);
  });
}

const windows = process.platform === "win32";

// Windows (PLAN 5.8). The environment of an external command: MSYS gets
// noglob, so that the commands of Git Bash do not expand `*`, `?`, `[...]`
// and `{a,b}` in their arguments, unless the user chose glob or noglob.
function windowsEnv(env) {
  const key = Object.keys(env).find((k) => k.toUpperCase() === "MSYS") ?? "MSYS";
  const msys = env[key] ?? "";
  if (!/(^|[\s:])(no)?glob([\s:]|$)/.test(msys)) env[key] = msys === "" ? "noglob" : `${msys} noglob`;
  return env;
}
// The environment of an external command: process.env with the `NAME=value`
// before it (PLAN 5.12). On Windows the names are the same in any case.
// With `env` (PLAN 5.21): stage.clear (-i) starts from nothing, and
// stage.unset (-u) has the names to remove. dir is the working directory of
// the stage, which goes into PWD (not on Windows), or null.
function childEnv(stage, dir = null) {
  const env = stage.clear ? {} : { ...process.env };
  const remove = (name) => { for (const k of Object.keys(env)) if (k === name || (windows && k.toUpperCase() === name.toUpperCase())) delete env[k]; };
  for (const name of stage.unset ?? []) remove(name);
  if (dir !== null && !windows && !stage.clear) env.PWD = dir;
  for (const [name, value] of Object.entries(stage.env ?? {})) {
    remove(name);
    env[name] = value;
  }
  return env;
}
// The working directory of an external command of stage: its own (env -C),
// that of the stage it runs in, or null (that of the process).
const stageDir = (stage) => stage.cwd ?? (cwdStore.getStore() ? cwd() : null);
const spawnOptions = (stage) => {
  const dir = stageDir(stage);
  const at = dir === null ? {} : { cwd: dir };
  if (windows) return { ...at, env: windowsEnv(childEnv(stage, dir)) };
  return stage.env || stage.clear || stage.unset?.length || dir !== null ? { ...at, env: childEnv(stage, dir) } : at;
};

// Linux (PLAN 5.10). Node.js joins a child to its parent by a socket, not a
// pipe; a reader that ends with bytes left unread resets the socket, so that
// the writer gets ECONNRESET ("yes: standard output: Connection reset by
// peer") instead of SIGPIPE. Two external commands are joined there by OS
// pipes, which ShlJS makes of FIFOs. A run of mkfifo takes about 4 ms, so it
// makes FIFOS of them at a time; each is opened at both ends and unlinked
// when it is used, and those left are unlinked when ShlJS exits. Not on
// macOS: there node does not see the end of a FIFO as its standard input
// when the writer ends (shima3/shljs#11, M4), and macOS has no such reset.
const linux = process.platform === "linux";

// macOS (PLAN 5.15): there a write to the socket of a reader that has ended
// fails now and then with ENOTCONN ("yes: stdout: Socket is not connected")
// instead of SIGPIPE, and node does not see the end of a FIFO. Node.js makes
// no OS pipes, but the helper of job control does: with `--pipes`, it only
// joins the commands, which stay in the process group of ShlJS. Without the
// helper built, the commands are joined by sockets.
const mac = process.platform === "darwin";
let pipeHelper;
function macHelper() {
  if (pipeHelper === undefined) {
    pipeHelper = findHelper();
  }
  return pipeHelper;
}

const FIFOS = 32;
let fifoDir = null;
let fifoCount = 0;
let fifoBroken = false;
const fifos = [];
function osPipes(count) {
  if (count === 0 || fifoBroken) return [];
  if (fifos.length < count) {
    if (fifoDir === null) {
      fifoDir = mkdtempSync(join(tmpdir(), "shljs-"));
      process.on("exit", () => {
        for (const path of fifos) try { unlinkSync(path); } catch {}
        try { rmdirSync(fifoDir); } catch {}
      });
    }
    const paths = Array.from({ length: Math.max(count, FIFOS) }, () => join(fifoDir, String(fifoCount++)));
    const r = spawnSync("mkfifo", ["-m", "600", ...paths], { stdio: "ignore" });
    if (r.error || r.status !== 0) {
      // Without mkfifo, the commands are joined by sockets as elsewhere.
      fifoBroken = true;
      for (const path of paths) try { unlinkSync(path); } catch {}
      return [];
    }
    fifos.push(...paths);
  }
  const paths = fifos.splice(0, count);
  const pipes = [];
  const opened = [];
  try {
    for (const path of paths) {
      // Opened for reading and writing first, so that neither end waits for
      // the other; the ends the commands get block as pipes do.
      const both = openSync(path, "r+");
      opened.push(both);
      const read = openSync(path, "r");
      opened.push(read);
      const write = openSync(path, "w");
      opened.push(write);
      closeSync(both);
      opened.splice(opened.indexOf(both), 1);
      pipes.push({ read, write });
    }
  } catch (e) {
    // EMFILE and the like: nothing opened here is kept.
    for (const fd of opened) try { closeSync(fd); } catch {}
    throw e;
  } finally {
    for (const path of paths) try { unlinkSync(path); } catch {}
  }
  return pipes;
}

// A line of output: UTF-8 if it is valid UTF-8; else, on Windows, in the code
// page of the console (PLAN 5.8), else UTF-8 with replacement characters.
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const utf8Lenient = new TextDecoder("utf-8", { ignoreBOM: true });
function decodeLine(bytes) {
  try {
    return utf8.decode(bytes);
  } catch {
    return (codePageDecoder() ?? utf8Lenient).decode(bytes);
  }
}

// The TextDecoder labels of the code pages of Windows that a console uses.
const CODE_PAGES = {
  866: "ibm866", 874: "windows-874", 932: "shift_jis", 936: "gbk", 949: "euc-kr", 950: "big5",
  1250: "windows-1250", 1251: "windows-1251", 1252: "windows-1252", 1253: "windows-1253",
  1254: "windows-1254", 1255: "windows-1255", 1256: "windows-1256", 1257: "windows-1257", 1258: "windows-1258",
};
let codePage; // undefined until looked up, then a TextDecoder or null
function codePageDecoder() {
  if (!windows) return null;
  if (codePage !== undefined) return codePage;
  codePage = null;
  try {
    // chcp says "Active code page: 932" in the language of Windows.
    const r = spawnSync("chcp.com", { encoding: "latin1", windowsHide: true });
    const n = /(\d+)\s*$/.exec(r.stdout ?? "")?.[1];
    if (n && CODE_PAGES[n]) codePage = new TextDecoder(CODE_PAGES[n]);
  } catch {
    // No chcp, or no decoder for the code page: UTF-8 with replacements.
  }
  return codePage;
}

// A directory for cd. On Windows, a path of Git Bash (`/c/Users`) becomes one
// of Windows (`C:\Users`); others (`/tmp`) go through cygpath when there is one
// (PLAN 5.8).
export function windowsPath(dir) {
  if (!windows || !dir.startsWith("/")) return dir;
  const m = /^\/([A-Za-z])(\/.*)?$/.exec(dir);
  if (m) return `${m[1].toUpperCase()}:\\${(m[2] ?? "").slice(1).replaceAll("/", "\\")}`;
  try {
    const r = spawnSync("cygpath", ["-w", dir], { encoding: "utf8", windowsHide: true });
    if (r.status === 0 && r.stdout.trim() !== "") return r.stdout.trim();
  } catch {
    // No cygpath: chdir reports the path as it is.
  }
  return dir;
}

// Too long a command line for the system (PLAN 5.29): many names of a glob
// can make one. E2BIG on Unix, ENAMETOOLONG on Windows.
const TOO_LONG = new Set(["E2BIG", "ENAMETOOLONG"]);
const tooLong = (name, where) => new ShellError(`${name}: the command line is too long; pass the names through a pipe, as $ glob 'build/*.o' | xargs rm`, { status: 126, ...where });

// Starts an external command. input is "inherit", {fd}, {source}, {os} (the
// stdout of the command before, joined by an OS pipe) or {bytes, writer} (on
// Windows, the stdout of the command before, which the parent relays as it
// is); out and err as in prepareStage, with {pipe: true} for a pipe to the
// next. Returns {child, state, done}, where done resolves to {code, signal,
// error, stopped, inputError}.
//
// On Windows a command does not end by SIGPIPE when its reader has ended:
// commands of MSYS end with the status 13 << 8.
// There a command whose reader stopped while it ran is not a failure,
// whatever its status (PLAN 5.3); state.readerStopped tells that.
//
// On Windows a program of MSYS cannot write to a file that node opened to
// add to ({fd, append}: the handle may append, not write), so the parent
// adds what it reads from a pipe (PLAN 5.8). The descriptor goes into kept,
// and is closed when the pipes end.
function startExternal(stage, input, out, err, owned, kept) {
  const fdOf = (x) => {
    if (x === "inherit") return "inherit";
    if (x.append || x.writable || x.readable) return "pipe";
    if (x.fd !== undefined) return x.fd;
    if (x.os) return x.os;
    return "pipe";
  };
  // A command that can be stopped (PLAN 5.27) is a process group of its own
  // on Unix, so that the commands it starts stop with it.
  const group = !windows && (stopStore.getStore() !== undefined || stage.streamed);
  let child;
  try {
    child = spawn(stage.name, stage.args, { stdio: [fdOf(input), fdOf(out), fdOf(err)], ...spawnOptions(stage), ...(group ? { detached: true } : {}) });
  } catch (e) {
    // On Windows, too long a command line throws here (S9's review, #78).
    if (TOO_LONG.has(e.code)) throw tooLong(stage.name, stage.where);
    throw e;
  }
  // The parent keeps no end of a pipe between two commands, so that the
  // writer gets SIGPIPE when the reader ends.
  if (input.os) input.os.destroy();
  // running ends when the process exits, not when its pipes close: the
  // output that the parent relays stays open until the reader ends.
  const state = { running: true, readerStopped: false, sinkStopped: false, group };
  child.on("exit", () => { state.running = false; });
  // The reader of a data stream that it writes into stopped while it ran
  // (PLAN 5.48): not a failure, whatever its status, on any system.
  const readerStopped = () => { if (state.running) state.readerStopped = state.sinkStopped = true; };
  const exited = new Promise((resolve) => {
    child.on("error", (error) => resolve({ error }));
    child.on("close", (code, signal) => resolve({ code, signal }));
  }).finally(() => { state.running = false; });
  if (input.bytes) {
    // On Windows a program of MSYS misreads the pipe that node gives the
    // writer (shima3/shljs#3), so the parent relays the bytes. When this
    // command ends, the writer loses its reader.
    child.stdin.on("error", () => {});
    let written = false;
    input.bytes.on("end", () => { written = true; });
    input.bytes.pipe(child.stdin);
    exited.then(() => {
      if (input.writer.state.running && !written) input.writer.state.readerStopped = true;
      input.bytes.destroy();
    });
  }
  const work = [];
  let inputError = null;
  if (input.readable) {
    // The bytes of a Node.js stream (PLAN 5.36); a command that ends first
    // leaves the rest unread.
    child.stdin.on("error", () => {});
    input.readable.pipe(child.stdin);
    exited.then(() => input.readable.unpipe(child.stdin));
  }
  if (out.writable) work.push(sendBytes(child.stdout, out.writable));
  if (err.writable && err.writable !== out.writable) work.push(sendBytes(child.stderr, err.writable));
  else if (err.writable) child.stderr.on("data", (b) => { if (!err.writable.destroyed) err.writable.write(b); });
  if (input.source) {
    work.push(feed(child.stdin, input.source).catch((e) => { inputError = e; child.stdin.destroy(); }));
  }
  const cut = () => cutChild(child, state);
  if (out.sink) work.push(drain(child.stdout, out.sink, readerStopped, cut));
  if (err.sink) work.push(drain(child.stderr, err.sink, readerStopped, cut));
  const adding = new Map(); // fd -> the promises of its pipes
  // A failure to add (a full disk) fails the command, as the write error of
  // the command itself would (M1's review, shima3/shljs#60).
  let addError = null;
  for (const [x, pipe] of [[out, child.stdout], [err, child.stderr]]) {
    if (!x.append) continue;
    kept.add(x.fd);
    const ended = new Promise((resolve) => {
      pipe.on("data", (bytes) => {
        try {
          writeSync(x.fd, bytes);
        } catch (e) {
          addError ??= new ShellError(`${stage.name}: write error: ${e.message}`, { status: 1, ...stage.where });
          pipe.destroy();
          resolve();
        }
      });
      pipe.on("close", resolve);
      pipe.on("error", resolve);
    });
    adding.set(x.fd, [...(adding.get(x.fd) ?? []), ended]);
  }
  for (const [fd, ended] of adding) work.push(Promise.all(ended).then(() => closeSync(fd)));
  const done = (async () => {
    const r = await exited;
    const results = await Promise.all(work);
    if (out.sink && out.close) out.sink.close();
    if (input.source instanceof DataStream && owned.has(input.source)) input.source.cancel();
    // A command whose reader stopped fails only as it ends: by SIGPIPE it does
    // not fail, by an exit status it does, as in bash with pipefail. Windows
    // has no SIGPIPE (above).
    // A command stopped because a stage after it ended (PLAN 5.38) does
    // not fail when a signal ended it. One that ended with a status had
    // ended by itself before the signal came (it may not have been told to
    // node yet when it was cut), or failed as it wrote (EPIPE), as in bash.
    // Nor does one whose data stream lost its reader (PLAN 5.48): where
    // Node.js joins it by a socket, it gets ECONNRESET, not SIGPIPE.
    return { ...r, inputError: inputError ?? addError, stopped: (windows && state.readerStopped) || state.sinkStopped || (state.cut === true && !!r.signal) };
  })();
  return { child, state, done };
}

// How long a command that SIGPIPE did not end gets before SIGTERM (PLAN
// 5.38): Node.js and Python ignore SIGPIPE.
const CUT_GRACE = 100;

// The processes that pid started, and theirs (PLAN 5.38): on Linux from
// /proc (every task: a child that another thread started is only in that
// thread's children), elsewhere from ps. Empty when they cannot be read.
function descendants(pid) {
  const found = [];
  let childrenOf;
  if (linux) {
    childrenOf = (p) => {
      try {
        return readdirSync(`/proc/${p}/task`).flatMap((t) => {
          try {
            return readFileSync(`/proc/${p}/task/${t}/children`, "utf8").split(" ").filter(Boolean).map(Number);
          } catch {
            return [];
          }
        });
      } catch {
        return [];
      }
    };
  } else {
    const r = spawnSync("ps", ["-A", "-o", "pid=,ppid="], { encoding: "utf8" });
    const map = new Map();
    for (const l of (r.stdout ?? "").split("\n")) {
      const [c, pp] = l.trim().split(/\s+/).map(Number);
      if (!c || !pp) continue;
      map.set(pp, [...(map.get(pp) ?? []), c]);
    }
    childrenOf = (p) => map.get(p) ?? [];
  }
  const seen = new Set([pid]);
  const todo = [pid];
  while (todo.length > 0) {
    for (const c of childrenOf(todo.pop())) {
      if (seen.has(c)) continue;
      seen.add(c);
      found.push(c);
      todo.push(c);
    }
  }
  return found;
}

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
};
const signalAll = (pids, signal) => {
  for (const p of pids) {
    try {
      process.kill(p, signal);
    } catch {}
  }
};

// Stage k of a pipeline has ended: the stages before it that still run and
// write into the pipe to it are stopped, as if by SIGPIPE (PLAN 5.38,
// REFERENCE.md 8), with the commands they started: those are gathered first,
// as they lose their parent when it ends. An external command gets SIGPIPE,
// and SIGTERM if it has not ended CUT_GRACE ms later, with the commands it
// started meanwhile; on Windows it is ended at once, by stopTree. A stage
// that is a process group of its own (PLAN 5.27, 5.36) gets them as a
// group. A command function stops as it puts its next value: the reader of
// its output has already stopped. The helper does this itself for the
// commands it runs.
function cutBefore(started, k) {
  for (let j = k; j > 0; j--) {
    const before = started[j - 1];
    if (before.stage.io[1] !== NEXT || started[j].stage.io[0] !== "inherit") return;
    const { child, state } = before;
    if (!state?.running || state.cut || child?.pid === undefined) continue;
    state.cut = true;
    if (windows) {
      // No signals: only if it was still there to end, it was stopped.
      if (stopTree(child)) state.readerStopped = true;
      continue;
    }
    cutChild(child, state);
  }
}
// Stops an external command (not on Windows) and the commands it started,
// as if by SIGPIPE: SIGPIPE, then SIGTERM to those left after CUT_GRACE.
function cutChild(child, state) {
  const pid = child.pid;
  if (pid === undefined || !state.running) return;
  const tree = [...(state.group ? [-pid] : []), ...descendants(pid), pid];
  signalAll(tree, "SIGPIPE");
  setTimeout(() => {
    const left = tree.filter((p) => (p === pid ? state.running : p > 0 && alive(p)));
    if (left.length === 0 && !state.group) return;
    const more = left.flatMap((p) => descendants(p));
    signalAll([...(state.group ? [-pid] : []), ...more, ...left], "SIGTERM");
    // Not unref'd: what the stage started may outlive it and the script.
  }, CUT_GRACE);
}

// Starts a command function. input is "inherit", {fd} or {source}; out is
// "inherit", {fd} or {sink, close}.
// The streams it makes of {fd} own those descriptors: they go into kept.
// dir: the working directory of a stage of its own (PLAN 5.21), or null.
function startFunction(stage, input, out, owned, kept, dir = null) {
  if (input.fd !== undefined) kept.add(input.fd);
  if (out.fd !== undefined) kept.add(out.fd);
  let source;
  if (input === "inherit") source = lines(process.stdin);
  else if (input.fd !== undefined) source = lines(createReadStream(null, { fd: input.fd, autoClose: true }));
  else if (input.readable) source = lines(input.readable);
  else source = input.source;
  let sink;
  let writer = null;
  if (out.sink) {
    sink = out.sink;
  } else {
    sink = new DataStream();
    owned.add(sink);
    const writable = out === "inherit" ? process.stdout : out.writable ?? createWriteStream(null, { fd: out.fd, autoClose: true });
    // The function ends when what it wrote is in the file, so that a line
    // after it reads all of it (a file of `>`, PLAN 5.21 found it). A
    // stream of Node.js given to `>` is not ended (PLAN 5.36).
    writer = write(sink, writable).finally(() => (writable === process.stdout || out.writable ? undefined : new Promise((resolve) => writable.end(resolve))));
  }
  const done = (async () => {
    let result;
    try {
      const call = () => stage.fn(stage.args, source, sink);
      const status = await (dir === null ? call() : cwdStore.run({ dir }, call));
      if (status !== undefined && (typeof status !== "number" || !Number.isInteger(status))) {
        result = { error: new TypeError(`${stage.where.file}:${stage.where.line}: the command function ${stage.name} returned ${describe(status)}, not an exit status (an integer)`) };
      } else {
        result = { code: status ?? 0 };
      }
    } catch (e) {
      if (e instanceof ReaderStopped) result = { code: 0, stopped: true };
      else if (e instanceof Interrupted) result = { code: null, signal: "SIGINT" };
      else result = { error: e, thrown: true };
    }
    // The function has ended: its output ends, and what it did not read
    // stops being written.
    if (!out.sink || out.close) sink.close();
    if (source instanceof DataStream && owned.has(source)) source.cancel();
    if (writer) await writer;
    return result;
  })();
  return { done };
}

const statusOf = (r) => {
  if (r.stopped) return 0;
  if (r.signal) return r.signal === "SIGPIPE" ? 0 : 128 + (constants.signals[r.signal] ?? 0);
  return r.code ?? 0;
};

async function execute({ stages, fds, file, line }) {
  const owned = new Set(); // the data streams the runtime made
  const kept = new Set(); // the descriptors that streams of functions close
  const started = [];
  let unlisten = () => {};
  // With job control (PLAN 5.7), the external commands run through the
  // helper, in a process group of their own.
  const stop = stopStore.getStore();
  // A pipeline that writes to or reads from a stream of Node.js (PLAN
  // 5.36) stops when the stream closes first: its external commands run
  // as with stoppable(), each a process group, without the helper.
  const streams = [...new Set(stages.flatMap((s) => [s.io[0]?.readable, s.io[1]?.writable, s.io[2]?.writable]).filter(Boolean))];
  if (streams.length > 0) for (const s of stages) s.streamed = true;
  let plan = jobControl && !stop && streams.length === 0 && stages.some((s) => !s.fn) ? { stages: [], stdio: ["inherit", "inherit", "inherit", "pipe"] } : null;
  // The external commands joined by an OS pipe to the next: on Linux by a
  // FIFO; on macOS by the helper (PLAN 5.15).
  const joined = (stage, k) => stage.io[1] === NEXT && !stage.fn && !stages[k + 1].fn && stage.io[2] !== NEXT;
  if (!plan && !stop && streams.length === 0 && mac && stages.some(joined) && macHelper()) plan = { stages: [], stdio: ["inherit", "inherit", "inherit", "pipe"], pipes: macHelper() };
  const background = jobStore.getStore();
  let job = null;
  // Ctrl-C goes to the external commands, which are in the same process
  // group, and stops the command functions where they read or write; ShlJS
  // waits for the pipeline to end instead of ending at once (PLAN 3.9).
  let interrupted = false;
  const onInt = () => {
    interrupted = true;
    for (const s of owned) s.interrupt();
  };
  process.on("SIGINT", onInt);
  const onStop = () => {
    for (const s of started) if (s.child?.kill) stopTree(s.child);
    for (const s of owned) s.interrupt();
  };
  try {
    try {
      let input = stages[0].io[0];
      // The OS pipes between external commands on Linux.
      const pipes = linux && !plan ? osPipes(stages.filter(joined).length) : [];
      for (const p of pipes) fds.push(p.read, p.write);
      try {
        stages.forEach((stage, k) => {
          const next = stages[k + 1];
          let out = stage.io[1];
          let err = stage.io[2];
          let link = null;
          let relay = false;
          let pipe = null;
          if (out === NEXT) {
            // External commands are joined by an OS pipe, unless the standard
            // error goes into it too; a command function by a data stream.
            if (!stage.fn && !next.fn && err !== NEXT) {
              pipe = pipes.shift() ?? null;
              out = pipe ? { fd: pipe.write } : { pipe: true };
              relay = windows;
            } else {
              link = new DataStream();
              owned.add(link);
              out = { sink: link, close: true };
            }
            if (err === NEXT) err = { sink: link, close: false };
          }
          let s;
          if (stage.fn) {
            // A command function of a pipeline of two or more gets a working
            // directory of its own (PLAN 5.21).
            s = startFunction(stage, input, out, owned, kept, stage.cwd ?? (stages.length > 1 ? cwd() : null));
          } else if (plan) {
            s = planExternal(plan, stage, input, out, err, owned);
          } else {
            s = startExternal(stage, input, out, err, owned, kept);
          }
          started.push({ stage, ...s });
          if (next) {
            if (link) input = { source: link };
            else if (pipe) input = { fd: pipe.read };
            else if (relay) input = { bytes: s.child.stdout, writer: s };
            else input = { os: s.child.stdout };
            // A redirection of the input of a later command wins over the pipe.
            if (next.io[0] !== "inherit") {
              if (link) link.cancel();
              else if (!pipe) s.child.stdout.destroy();
              input = next.io[0];
            }
          }
        });
        if (plan?.pipes) {
          startPlan(plan, null, false);
        } else if (plan) {
          // Ctrl-C goes to the job's process group, not to shljs: a stage
          // that SIGINT killed stops the command functions.
          plan.onInterrupt = onInt;
          // The name of a command function is no word to read back: as it is.
          job = background ?? new Job(stages.map((s) => (s.fn ? s.where.command : s.where.command.map(shellWord)).join(" ")).join(" | "));
          startPlan(plan, job, !background);
        }
      } catch (e) {
        // A command that could not start (too long a command line): those
        // that started stop.
        onStop();
        throw e;
      }
    } finally {
      for (const fd of fds) if (!kept.has(fd)) closeSync(fd);
    }
    if (stop) {
      if (stop.aborted) onStop();
      else stop.addEventListener("abort", onStop, { once: true });
    }
    // A writable stream that closes before it is ended, or a readable that
    // fails: the page went away. The commands stop, and that is no failure.
    let gone = false;
    // Cut: a writable closed before it was ended, or a readable before its
    // end. A value given to both < and > (a socket) is looked at as a
    // writable. If a command that reads `< ${req}` ends first (head -c) and
    // req closes unread just as the pipeline settles, a failure before it
    // may be taken for a cut and dropped (S9's review, shima3/shljs#105).
    const ws = new Set(stages.flatMap((s) => [s.io[1]?.writable, s.io[2]?.writable]).filter(Boolean));
    const cut = (x) => x.errored || (x.destroyed && (ws.has(x) ? !x.writableEnded : !x.readableEnded));
    const onGone = () => {
      if (gone || !streams.some(cut)) return;
      gone = true;
      onStop();
    };
    for (const x of streams) { x.on("close", onGone); x.on("error", onGone); }
    unlisten = () => { for (const x of streams) { x.off("close", onGone); x.off("error", onGone); } };
    onGone();
    started.forEach((s, k) => s.done.then(() => cutBefore(started, k), () => cutBefore(started, k)));
    const finish = settle(started, statusOf, file, line, () => interrupted, () => gone);
    if (job && !background) {
      // Ctrl-Z: the job goes on without ShlJS waiting; the input ends.
      const stop = job.nextStop().then(() => STOPPED);
      if ((await Promise.race([finish.then(() => null, () => null), stop])) === STOPPED) {
        job.done = finish;
        job.add();
        job.watch();
        throw new JobStopped(job);
      }
    }
    return await finish;
  } finally {
    process.off("SIGINT", onInt);
    stop?.removeEventListener("abort", onStop);
    unlisten();
  }
}

// After a pipeline has started: waits for its commands, and throws as the
// last command that failed tells (PLAN 3.8).
async function settle(started, statusOf, file, line, interrupted, gone = () => false) {
  {
    const results = await Promise.all(started.map((s) => s.done));
    // Stopped because the stream it wrote to closed (PLAN 5.36).
    if (gone()) return;
    // An error thrown by a command function goes on as it is (PLAN 3.3).
    const thrown = results.find((r) => r.thrown);
    if (thrown) throw thrown.error;
    const statuses = results.map(statusOf);
    let failed = -1;
    results.forEach((r, k) => {
      if (r.error || r.inputError || statuses[k] !== 0) failed = k;
    });
    if (failed < 0) return;
    const r = results[failed];
    const name = started[failed].stage.name;
    const where = (status, signal = null) => ({
      command: started[failed].stage.where.command, file, line, status, signal,
      statuses: statuses.map((x, k) => (k === failed ? status : x)),
    });
    if (r.error) {
      if (r.error instanceof TypeError) throw r.error;
      if (r.error.code === "ENOENT") throw new ShellError(`${name}: command not found`, where(127));
      if (r.error.code === "EACCES") throw new ShellError(`${name}: permission denied`, where(126));
      if (TOO_LONG.has(r.error.code)) throw tooLong(name, where(126));
      throw new ShellError(`${name}: ${r.error.message}`, where(126));
    }
    if (r.inputError) throw r.inputError;
    if (r.signal === "SIGINT" && interrupted()) throw new ShellError(`${name}: interrupted`, where(130, "SIGINT"));
    if (r.signal) throw new ShellError(`${name}: killed by ${r.signal}`, where(statuses[failed], r.signal));
    throw new ShellError(`${name}: exit status ${statuses[failed]}`, where(statuses[failed]));
  }
}

// Runs a command line and waits for it: words are strings (literal words and
// template literals) and Values (`${...}`); redirs are {fd, op, target}; rest
// has the later commands of a pipeline, as [words, redirs] each.
export async function run(file, line, words, redirs = [], rest = []) {
  [words, redirs, rest] = await expandPatterns(file, line, [words, redirs, rest]);
  if (words[0] instanceof Builtin && words[0].name !== "env" && redirs.length === 0 && rest.length === 0) return runBuiltin(file, line, words[0], words.slice(1));
  await execute(await prepare(file, line, [[words, redirs], ...rest], null));
}

// The built-in commands (PLAN 3.10, 5.4): the transpiler puts builtin(name)
// in place of the first word, and `NAME=${...}` of export as assign().
class Builtin {
  constructor(name) { this.name = name; }
}
export const builtin = (name) => new Builtin(name);
class Assign {
  constructor(name, value, byName) { this.name = name; this.value = value; this.byName = byName; }
}
// byName: from `alias -f NAME` (PLAN 5.18).
export const assign = (name, value, byName = false) => new Assign(name, value instanceof Value ? value.value : value, byName);

// The commands started with `&` that wait has not waited for: {done, error,
// file, line}.
const jobs = [];

const report = (e) => {
  const where = e instanceof ShellError ? `${e.file}:${e.line}: ` : "";
  process.stderr.write(`shljs: ${where}${e.message}\n`);
};

// When the program ends, the failures of the commands that nobody waited for
// go to the standard error; they do not change the exit status (PLAN 3.8).
process.on("exit", () => {
  for (const j of jobs) if (j.error) report(j.error);
});

// print(text) writes what a built-in shows, one line or more ending with
// "\n": to the standard output, or, when the built-in is a command of a
// pipeline or has a redirection, to its output (PLAN 5.21).
const stdoutPrint = (text) => { process.stdout.write(text); };
async function runBuiltin(file, line, b, words, print = stdoutPrint) {
  const name = b.name;
  const fail = (message, status, args) => new ShellError(`${name}: ${message}`, { status, command: [name, ...args], file, line });
  if (name === "export") {
    const shown = words.map((w) => (w instanceof Assign ? `${w.name}=${String(w.value)}` : externalArgs([w])[0]));
    if (words.length === 0) throw fail("write NAME=value", 2, shown);
    const pairs = words.map((w) => {
      if (w instanceof Assign) return [w.name, String(w.value)];
      const s = externalArgs([w]);
      if (s.length !== 1 || !s[0].includes("=")) throw fail(`${s.join(" ")}: write NAME=value`, 2, shown);
      return [s[0].slice(0, s[0].indexOf("=")), s[0].slice(s[0].indexOf("=") + 1)];
    });
    for (const [n] of pairs) {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(n)) throw fail(`'${n}': not a valid identifier`, 1, shown);
    }
    for (const [n, value] of pairs) process.env[n] = value;
    return;
  }
  if (name === "alias" || name === "unalias") return runAlias(name, words, fail, print);
  if (words.some((w) => w instanceof Assign)) throw fail("NAME=${...} is for export and alias", 2, []);
  const args = externalArgs(words);
  if (name === "cd") {
    if (args.length > 1) throw fail("too many arguments", 1, args);
    const dir = args[0] ?? process.env.HOME ?? homedir();
    // In a stage of its own, cd changes the working directory of the stage
    // (PLAN 5.21).
    const store = cwdStore.getStore();
    if (store) {
      const target = resolve(store.dir, windowsPath(dir));
      try {
        if (!statSync(target).isDirectory()) throw Object.assign(new Error(), { code: "ENOTDIR" });
        accessSync(target, fsConstants.X_OK);
      } catch (e) {
        const why = { ENOENT: "No such file or directory", ENOTDIR: "Not a directory", EACCES: "Permission denied" }[e.code] ?? e.message;
        throw fail(`${dir}: ${why}`, 1, args);
      }
      store.dir = target;
      return;
    }
    const before = process.cwd();
    try {
      process.chdir(windowsPath(dir));
    } catch (e) {
      const why = { ENOENT: "No such file or directory", ENOTDIR: "Not a directory", EACCES: "Permission denied" }[e.code] ?? e.message;
      throw fail(`${dir}: ${why}`, 1, args);
    }
    // As bash does, PWD and OLDPWD tell the commands where they are, as the
    // physical paths (PLAN 5.21). Not on Windows, whose programs do not use
    // them, and whose MSYS programs want POSIX paths there.
    if (!windows) {
      process.env.OLDPWD = before;
      process.env.PWD = process.cwd();
    }
    return;
  }
  if (name === "exit") {
    if (args.length > 1) throw fail("too many arguments", 2, args);
    const status = args.length === 0 ? 0 : Number(args[0]);
    if (args.length === 1 && !/^[0-9]+$/.test(args[0].trim())) throw fail(`${args[0]}: numeric argument required`, 2, args);
    // What has been written goes out before the process ends.
    await new Promise((resolve) => process.stdout.write("", resolve));
    await new Promise((resolve) => process.stderr.write("", resolve));
    process.exit(status & 255);
  }
  if (name === "jobs" || name === "fg" || name === "bg") return runJobBuiltin(name, args, fail, print);
  if (name === "bashroom") {
    if (args.length > 0) throw fail("takes no arguments", 2, args);
    return runBashroom(file, line, fail);
  }
  if (name === "wait") {
    if (args.length > 0) throw fail("arguments are not supported yet; wait waits for all", 2, args);
    // The first failure is thrown; the others go to the standard error.
    const waited = jobs.splice(0);
    // A job of job control that wait waits for is not told as Done.
    for (const j of waited) if (j.job) j.job.waited = true;
    await Promise.all(waited.map((j) => j.done));
    for (const j of waited) if (j.job) table.delete(j.job.id);
    const failed = waited.filter((j) => j.error);
    for (const j of failed.slice(1)) report(j.error);
    if (failed.length > 0) throw failed[0].error;
  }
}

// bashroom (PLAN 5.44): a real interactive bash, with the terminal as it is.
// The rc file that ShlJS gives it reads ~/.bashrc and the functions and
// aliases of the room before, writes down the environment (start), and when
// bash ends writes the environment (env, last), the working directory (pwd)
// and the functions and aliases (defs) in $SHLJS_ROOM. The environment is
// NAME=value ending with NUL each, from compgen -e: the env of macOS has no
// -0 (M1, shima3/shljs#230). On Windows ($OSTYPE msys or cygwin) the PATH
// and the working directory are written in the form of Windows (cygpath).
// Without \r, as ROOM_PIPE below.
const ROOM_RC = `# The rc file of bashroom (ShlJS, PLAN 5.44).
[ -f ~/.bashrc ] && . ~/.bashrc
[ -f "$SHLJS_ROOM/defs" ] && . "$SHLJS_ROOM/defs"
# Git Bash says msys here, and cygwin in the CI of GitHub (windows-latest).
__shljs_windows() { case "$OSTYPE" in msys*|cygwin*) return 0;; esac; return 1; }
__shljs_env() {
  local n
  for n in $(compgen -e); do
    if [ "$n" = PATH ] && __shljs_windows; then
      printf '%s=%s\\0' "$n" "$(cygpath -w -p "$PATH")"
    else
      printf '%s=%s\\0' "$n" "\${!n}"
    fi
  done
}
__shljs_leave() {
  { declare -f; alias -p; } > "$SHLJS_ROOM/defs"
  if __shljs_windows; then cygpath -m "$PWD"; else printf '%s\\n' "$PWD"; fi > "$SHLJS_ROOM/pwd"
  __shljs_env > "$SHLJS_ROOM/env"
}
__shljs_env > "$SHLJS_ROOM/start"
trap __shljs_leave EXIT
`.replaceAll("\r", "");
// The folder of the room: one for the process, removed when it ends. It
// has the rc file of the room and the script of `bashroom cmd |$ f`.
let roomDir = null;
function makeRoomDir() {
  if (roomDir !== null) return;
  roomDir = mkdtempSync(join(tmpdir(), "shljs-room-"));
  writeFileSync(join(roomDir, "rc"), ROOM_RC);
  const made = roomDir;
  process.on("exit", () => rmSync(made, { recursive: true, force: true }));
}
// The bash of the room: the first bash in the PATH; on Windows that of Git
// Bash (the folder of msys-2.0.dll), not the bash.exe of WSL.
function findBash() {
  if (windows) {
    const d = msysBinDir();
    return d && existsSync(join(d, "bash.exe")) ? join(d, "bash.exe") : null;
  }
  for (const d of (process.env.PATH ?? "").split(delimiter)) {
    if (!d) continue;
    const p = join(d, "bash");
    try {
      if (statSync(p).isFile()) {
        accessSync(p, fsConstants.X_OK);
        return p;
      }
    } catch {
      // Not here: the next folder.
    }
  }
  return null;
}
const readEnvFile = (path) => new Map(readFileSync(path, "utf8").split("\0").filter(Boolean).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
// The names that bash sets itself, or that ShlJS gives it.
const ROOM_KEEP = new Set(["SHLVL", "_", "PWD", "OLDPWD", "SHLJS_ROOM"]);
async function runBashroom(file, line, fail) {
  const bash = findBash();
  if (!bash) throw fail("bash: command not found", 127, []);
  makeRoomDir();
  // bash of Git Bash takes C:/... but not C:\... in these.
  const at = (f) => join(roomDir, f).replaceAll("\\", "/");
  for (const f of ["start", "env", "pwd"]) rmSync(at(f), { force: true });
  const p = await prepare(file, line, [[[new Value(bash), "--rcfile", at("rc"), "-i"], []]], null);
  p.stages[0].env = { SHLJS_ROOM: at(""), BASH_SILENCE_DEPRECATION_WARNING: "1" };
  let error = null;
  try {
    await execute(p);
  } catch (e) {
    error = e;
  }
  // The status that bash ends with is not a failure, but a bash that did
  // not start is.
  if (!existsSync(at("start"))) throw error ?? fail("bash did not read the rc file of ShlJS", 1, []);
  if (!existsSync(at("env")) || !existsSync(at("pwd"))) {
    process.stderr.write("shljs: bashroom: bash ended without writing its state (by exec, a signal, or a trap on EXIT of your own); nothing came back\n");
    return;
  }
  // The environment variables set, changed or unset in the room; not what
  // ~/.bashrc set, and not those that Git Bash wrote in its own form.
  const start = readEnvFile(at("start"));
  const end = readEnvFile(at("env"));
  for (const [n, value] of end) if (!ROOM_KEEP.has(n) && start.get(n) !== value) process.env[n] = value;
  for (const n of start.keys()) if (!ROOM_KEEP.has(n) && !end.has(n)) delete process.env[n];
  // The working directory, as cd sets it.
  const dir = readFileSync(at("pwd"), "utf8").replace(/\n$/, "");
  const store = cwdStore.getStore();
  if (store) {
    store.dir = dir;
    return;
  }
  const before = process.cwd();
  if (resolve(dir) === before) return;
  try {
    process.chdir(dir);
  } catch (e) {
    process.stderr.write(`shljs: bashroom: ${dir}: ${e.message}\n`);
    return;
  }
  if (!windows) {
    process.env.OLDPWD = before;
    process.env.PWD = process.cwd();
  }
}

// `$ bashroom cmd ... |$ f` (PLAN 5.45): runs the bash command text as a
// child, with this script of the folder of the room, and calls f(input,
// output) with its standard output (a Readable) and input (a Writable). The
// text comes in SHLJS_BASH, not in an argument, which MSYS would parse again
// on Windows; the functions and aliases of the room come first, if it has
// been entered. Without \r, which a checkout of Windows puts in this file.
// It is given in SHLJS_PIPE to a line of bash -c, not in a file of the
// folder of the room, which may be removed before bash reads it when ShlJS
// ends at once (M1's review of #233). The line has no quotes, which MSYS
// takes away: no splitting and no globs (IFS empty, set -f), undone first.
const ROOM_PIPE = `unset IFS SHLJS_PIPE
set +f
__shljs_text=$SHLJS_BASH
unset SHLJS_BASH
if [ -n "$SHLJS_ROOM" ] && [ -f "$SHLJS_ROOM/defs" ]; then shopt -s expand_aliases; . "$SHLJS_ROOM/defs"; fi
unset SHLJS_ROOM
eval "$__shljs_text"`.replaceAll("\r", "");
// The `NAME=value` words before `bashroom` (PLAN 5.52), as pairs of a name
// and a value: strings for the environment of the command, as NAME=value
// before an external command (5.12).
const roomVars = (pairs) => Object.fromEntries((pairs ?? []).map(([n, t]) => [n, String(t instanceof Value ? t.value : t)]));
// A room as a child, for |$ and <$ >$ 2>$: {stdin, stdout, stderr} (the
// streams of the fds in io, else null), ended (a promise of {code, signal},
// or {interrupted} after Ctrl-C, or {error}), kill() and cut() (a Writable
// went away, PLAN 5.51). bash is a child process (PLAN 5.45, 5.46); brush
// runs in the addon (5.54 stage 3).
async function bashChild(where, text, vars, io) {
  const bash = findBash();
  if (!bash) throw new ShellError("bashroom: bash: command not found", { status: 127, ...where });
  makeRoomDir();
  const room = roomDir.replaceAll("\\", "/");
  const dir = cwdStore.getStore() ? cwd() : null;
  const env = childEnv({ env: { ...roomVars(vars), SHLJS_BASH: text, SHLJS_ROOM: room, SHLJS_PIPE: ROOM_PIPE } }, dir);
  const child = spawn(bash, ["-c", "set -f;IFS=;eval $SHLJS_PIPE"], {
    ...(dir === null ? {} : { cwd: dir }),
    env: windows ? windowsEnv(env) : env,
    stdio: [0, 1, 2].map((fd) => (io.includes(fd) ? "pipe" : "inherit")),
    windowsHide: true,
  });
  const ended = new Promise((resolve) => child.on("close", (code, signal) => resolve({ code, signal })));
  // For cutChild: the bash runs until it exits.
  const state = { running: true };
  child.on("exit", () => { state.running = false; });
  try {
    await new Promise((resolve, reject) => {
      child.once("spawn", resolve);
      child.once("error", reject);
    });
  } catch (e) {
    throw new ShellError(`bashroom: ${e.message}`, { status: e.code === "ENOENT" ? 127 : 126, ...where });
  }
  return {
    stdin: child.stdin, stdout: child.stdout, stderr: child.stderr, ended,
    kill: () => child.kill("SIGTERM"),
    // The bash and the commands it started stop, as a stage before one
    // that ended (5.38): the bash has no process group of its own, so they
    // are found by descendants. On Windows, as 5.36.
    cut: () => {
      if (state.cut) return;
      state.cut = true;
      if (windows) stopTree(child);
      else cutChild(child, state);
    },
  };
}
// The environment of ShlJS for brush (of the stage, PLAN 5.21): on Windows,
// process.env has Path, which brush does not see as PATH (S9's review of
// shima3/shljs#251).
const brushEnv = (dir) => Object.entries(childEnv({}, cwdStore.getStore() ? dir : null)).map(([k, v]) => [windows && k.toUpperCase() === "PATH" ? "PATH" : k, v]);
// The calls of brushroom that run or wait to run: brush.NAME is an error
// while there are any (PLAN 5.54, decision 1).
let brushRuns = 0;
// Whether a brushroom runs: then the addon answers only after it.
export const brushBusy = () => brushRuns > 0;
function brushChild(where, text, vars, io, over = null) {
  const brush = loadBrush();
  if (!brush) throw new ShellError(`brushroom: ${NO_BRUSH}`, { status: 127, ...where });
  const dir = cwd();
  // Ctrl-C goes to the commands that brush runs, which are in the process
  // group of ShlJS, and the rest of the text is left (brush itself would go
  // on to the next command). A second Ctrl-C ends ShlJS: brush cannot be
  // stopped in a loop of its own built-ins (while :; do :; done).
  let interrupts = 0;
  const onInt = () => {
    brush.interrupt();
    if (++interrupts < 2) return;
    process.stderr.write("shljs: brushroom: interrupted twice; ShlJS ends\n");
    process.exit(130);
  };
  // Listened to before the text starts: the shell thread of brush, when it
  // begins the text, takes the handler of SIGINT that is there as the one to
  // go on to, and that must be the one of Node.js that calls onInt. Listened
  // to after start, the handler of Node.js might be put after brush's, which
  // then no longer hears Ctrl-C (and brush goes on with the text), or brush
  // might go on to the handler that ends Node.js (once), over and over
  // (shima3/shljs#264).
  process.on("SIGINT", onInt);
  let r;
  try {
    r = brush.start(text, dir, over ? over(brushEnv(dir)) : brushEnv(dir), Object.entries(roomVars(vars)), [0, 1, 2].map((fd) => io.includes(fd)));
  } catch (e) {
    process.off("SIGINT", onInt);
    throw new ShellError(e.message, { status: 1, ...where });
  }
  brushRuns++;
  let killed = false;
  // An error in connecting to a named pipe (Windows): the text is stopped,
  // and fails with it (M4's review of shima3/shljs#257).
  let connectError = null;
  // The ends of the pipes, which ShlJS closes (net.Socket of a file
  // descriptor: a pipe, as the streams of a child). On Windows, named pipes
  // that ShlJS connects to (S9, shima3/shljs#256): a connection is both
  // ways, and the input of brush ends only when it is closed, so it is
  // destroyed when its writing has finished.
  const end = (fd) => {
    if (r.names?.[fd]) {
      const s = connect(r.names[fd]);
      const failed = (e) => {
        connectError ??= e;
        kill();
      };
      s.once("error", failed);
      s.once("connect", () => s.off("error", failed));
      if (fd === 0) s.on("finish", () => s.destroy());
      return s;
    }
    return r.fds[fd] < 0 ? null : new Socket({ fd: r.fds[fd], readable: fd !== 0, writable: fd === 0 });
  };
  const ended = r.done.then(
    (status) => {
      if (connectError) return { error: `brushroom: ${connectError.message}` };
      // -1: stopped, by kill or cut, or by Ctrl-C, which the addon saw (on
      // Windows, ShlJS may not hear of it while brush waits for a child, S9
      // in shima3/shljs#253).
      if (status === -1 && killed) return { code: null, signal: "SIGTERM" };
      if (status === -1 || (status === 130 && interrupts > 0)) return { interrupted: true };
      // 256 and more: exit ended the shell of brush (not in a subshell),
      // which ends shljs --brush (PLAN 5.54). A script goes on.
      return { code: status & 255, signal: null, exit: status >= 256 };
    },
    (e) => ({ error: e.message }),
  ).finally(() => {
    brushRuns--;
    process.off("SIGINT", onInt);
  });
  // The ends are closed too: the input of brush is left unended when f
  // throws (M4's review of shima3/shljs#257).
  const ends = [];
  const kill = () => {
    killed = true;
    r.run.stop();
    for (const s of ends) s?.destroy();
  };
  ends.push(end(0), end(1), end(2));
  return { stdin: ends[0], stdout: ends[1], stderr: ends[2], ended, kill, cut: kill };
}
const startRoom = (kind, where, text, vars, io) => (kind === "brushroom" ? brushChild(where, text, vars, io) : bashChild(where, text, vars, io));
// The failure of a room as its ended gave it, or null.
function roomFailure(kind, r, where) {
  if (r.error) return new ShellError(r.error, { status: 1, ...where });
  if (r.interrupted) return new ShellError(`${kind}: interrupted`, { status: 130, signal: "SIGINT", ...where });
  if (r.signal) return new ShellError(`${kind}: killed by ${r.signal}`, { status: 128 + (constants.signals[r.signal] ?? 0), signal: r.signal, ...where });
  if (r.code !== 0) return new ShellError(`${kind}: exit status ${r.code}`, { status: r.code, ...where });
  return null;
}

export const bashroomPipe = (file, line, text, vars, fn) => roomPipe("bashroom", file, line, text, vars, fn);
export const brushroomPipe = (file, line, text, vars, fn) => roomPipe("brushroom", file, line, text, vars, fn);
async function roomPipe(kind, file, line, text, vars, fn) {
  const where = { command: [kind, text], file, line };
  if (typeof fn !== "function") throw new TypeError(`${file}:${line}: ${kind} ... |$ takes a function (input, output) => ..., not ${describe(fn)}`);
  const child = await startRoom(kind, where, text, vars, [0, 1]);
  // A command that ends before it reads all: writing then fails (EPIPE),
  // which is no failure of f.
  child.stdin.on("error", () => {});
  try {
    await fn(child.stdout, child.stdin);
  } catch (e) {
    child.kill();
    await child.ended;
    throw e;
  }
  if (!child.stdin.writableEnded) child.stdin.end();
  // f returned without reading all: input is closed, as by break, so that a
  // command that does not end (yes, tail -f) ends, as `yes | true` of bash
  // (M1's review of shima3/shljs#232). Not when f left a data listener or a
  // pipe on input, which reads on after f returns: then the command is
  // waited for.
  const out = child.stdout;
  if (!out.readableEnded && !out.destroyed && out.listenerCount("data") === 0 && out.readableFlowing !== true) out.destroy();
  const stopped = out.destroyed && !out.readableEnded;
  // brush is stopped too: its built-ins do not end by SIGPIPE, as they are
  // in ShlJS (PLAN 5.54 stage 3).
  if (stopped && kind === "brushroom") child.kill();
  const r = await child.ended;
  // After f stopped reading, the status is not looked at: the command ends
  // by SIGPIPE, or, where Node.js joins it by a socket (Linux) or on
  // Windows, by a failure to write ("Connection reset by peer").
  if (stopped && !r.interrupted) return;
  const failure = roomFailure(kind, r, where);
  if (failure) throw failure;
}

// `$ bashroom cmd ... <$ x >$ y 2>$ z` (PLAN 5.46): io has the values of the
// variables written, by fd (0, 1, 2); returns their new values. A string or
// a Buffer is the input, or is replaced by the output; a data stream gives
// or gets lines; a Readable is the input, or gets another one, of what is
// left of it and then the new output. undefined gets the stream of the
// child with bg (a `&`), and the line returns at once (wait waits for it);
// without bg, an output is read to its end, and given as a Readable. Run as
// `|$` (5.45). fixed has the names of the constants (and imports) by fd,
// which are not assigned.
export const bashroomIO = (file, line, text, io, fixed = {}, bg = false, vars = null) => roomIO("bashroom", file, line, text, io, fixed, bg, vars);
export const brushroomIO = (file, line, text, io, fixed = {}, bg = false, vars = null) => roomIO("brushroom", file, line, text, io, fixed, bg, vars);
// after: for a line of shljs --brush (brushLineIO), called when the text has
// ended without &; it returns true when the text ended by exit.
async function roomIO(kind, file, line, text, io, fixed, bg, vars, after = null) {
  const where = { command: [kind, text], file, line };
  // On a line of shljs --brush, one line without a stack, as its other
  // failures (S9's review of shima3/shljs#272).
  const bad = (message) => (after ? new ShellError(`${kind}: ${message}`, { status: 1, ...where }) : new TypeError(`${file}:${line}: ${kind}: ${message}`));
  const sign = { 0: "<$", 1: ">$", 2: "2>$" };
  const fds = Object.keys(io).map(Number);
  const bytes = (x) => x instanceof Uint8Array;
  const writableOnly = (x) => isWritable(x) && !isReadable(x);
  const iterable = (x) => x !== null && typeof x === "object" && (typeof x[Symbol.iterator] === "function" || typeof x[Symbol.asyncIterator] === "function");
  for (const fd of fds) {
    const x = io[fd];
    if (x === undefined) {
      if (fd === 0 && !bg) throw bad(`<$ with undefined gets the input of the command, which cannot be written before the line returns: end the line with &`);
      continue;
    }
    if (typeof x === "string" || bytes(x) || isReadable(x)) {
      if (bg && fd !== 0 && !isReadable(x)) throw bad(`${sign[fd]} with a string or a Buffer cannot be on a line with &, which returns before the output is there; use a data stream`);
      continue;
    }
    if (fd === 0 && iterable(x)) continue;
    if (fd !== 0 && x instanceof DataStream) {
      if (x.closed) throw bad(`${sign[fd]} takes a data stream that is not closed`);
      continue;
    }
    // A Writable (PLAN 5.51), as > ${res} of a command line.
    if (fd !== 0 && isWritable(x)) continue;
    throw bad(`${sign[fd]} takes undefined, a string, a Buffer, a Readable${fd === 0 ? " or an iterable" : ", a data stream or a Writable"}, not ${describe(x)}`);
  }
  for (const [fd, name] of Object.entries(fixed)) {
    if (io[fd] === undefined) throw bad(`${name} is a constant, and undefined; ${sign[fd]} puts a stream in it: declare it with let`);
    if (fd !== "0" && !(io[fd] instanceof DataStream || writableOnly(io[fd]))) throw bad(`${name} is a constant; ${sign[fd]} replaces a string, a Buffer or a Readable: declare it with let, or put a data stream or a Writable in it`);
  }
  const child = await (after ? brushChild(where, text, vars, fds, brushOver) : startRoom(kind, where, text, vars, fds));
  // Writing to a command that has ended fails (EPIPE): no failure.
  child.stdin?.on("error", () => {});
  const result = {};
  const tasks = [];
  let stopped = false;
  for (const fd of fds) {
    const x = io[fd];
    const s = [child.stdin, child.stdout, child.stderr][fd];
    if (fd === 0) {
      result[fd] = x ?? s;
      if (x !== undefined) tasks.push(feedChild(s, x));
    } else if (x instanceof DataStream) {
      result[fd] = x;
      tasks.push(linesInto(s, x).then((st) => { if (st) stopped = true; }));
    } else if (writableOnly(x)) {
      result[fd] = x;
      tasks.push(bytesTo(s, x).then((st) => {
        if (!st) return;
        stopped = true;
        child.cut();
      }));
    } else if (x === undefined || isReadable(x)) {
      // With &, the stream of the child; without, the whole output.
      const all = bg ? null : chunksOf(s);
      const out = bg ? s : Readable.from(all, { objectMode: false });
      if (!bg) tasks.push(all.ready);
      result[fd] = x === undefined ? out : Readable.from(chainChunks(x, out), { objectMode: false });
    } else tasks.push(bytesOf(s).then((b) => { result[fd] = typeof x === "string" ? b.toString("utf8") : b; }));
  }
  const finish = async () => {
    await Promise.all(tasks);
    const r = await child.ended;
    if (after && !bg && after(r)) return;
    // The reader of a data stream stopped first: no failure (PLAN 3.8).
    if (stopped && !r.interrupted) return;
    const failure = roomFailure(kind, r, where);
    if (failure) throw failure;
  };
  if (bg) {
    const entry = { error: null };
    entry.done = finish().then(() => {}, (e) => { entry.error = e; });
    jobs.push(entry);
    return result;
  }
  await finish();
  return result;
}
// `$ brushroom cmd ...` (PLAN 5.54): runs the bash text in the shell of
// brush, which the addon keeps as long as the process; its variables and
// functions stay from one call to the next. The working directory and the
// environment are those of ShlJS (of the stage, PLAN 5.21) at each call.
// The standard input, output and error are those of ShlJS. The shell runs
// one text at a time: a call waits for the one before. A status other than
// 0 is a failure. With |$ and <$ >$ 2>$, brushroomPipe and brushroomIO.
const NO_BRUSH = "the addon of brush is not there: install @shima3/shljs-brush, or run npm run build-brush in the clone of ShlJS";
// A line of shljs --brush (PLAN 5.54): the text goes to brush as it is,
// with the input and the outputs of ShlJS. Then the working directory of
// ShlJS becomes that of brush (cd stays, as in the room of bashroom, 5.44):
// the working directory of its shell, not PWD, which may be that of Git
// Bash on Windows (S9's review of shima3/shljs#268). PWD and OLDPWD of brush
// go to the next line, so that cd - and $PWD work as in bash; the addon
// sets them from the environment at each run, which on Windows cd does not
// change (5.21), and they go only while ShlJS stays where brush left it
// (S9's review of #268).
// The status, or with exit, { exit: status }; a failure is a ShellError, as
// of brushroom.
const physical = (dir) => {
  try {
    return realpathSync(dir);
  } catch {
    return resolve(dir);
  }
};
let brushPwd = null;
const brushOver = (env) => {
  if (!brushPwd || brushPwd.cwd !== process.cwd()) return env;
  const k = (n) => (windows ? n.toUpperCase() : n);
  const out = env.filter(([n]) => !Object.hasOwn(brushPwd.vars, k(n)));
  return out.concat(Object.entries(brushPwd.vars).filter(([, v]) => v !== undefined));
};
const brushCarry = (r) => {
  if (!r.error && !r.interrupted) {
    const brush = loadBrush();
    const vars = {};
    for (const n of ["PWD", "OLDPWD"]) vars[n] = brush.get(n)?.value ?? undefined;
    const pwd = brush.cwd();
    if (typeof pwd === "string" && pwd !== "" && physical(pwd) !== process.cwd()) {
      const before = process.cwd();
      try {
        process.chdir(pwd);
        if (!windows) {
          process.env.OLDPWD = before;
          process.env.PWD = process.cwd();
        }
      } catch (e) {
        process.stderr.write(`shljs: brushroom: cd ${pwd}: ${e.message}\n`);
      }
    }
    brushPwd = { cwd: process.cwd(), vars };
  }
};
export async function brushLine(text) {
  const where = { command: ["brushroom", text], file: "repl", line: 1 };
  const r = await brushChild(where, text, null, [], brushOver).ended;
  brushCarry(r);
  if (r.exit) return { exit: r.code };
  const failure = roomFailure("brushroom", r, where);
  if (failure) throw failure;
  return undefined;
}
// A line with <$ x, >$ x or 2>$ x at its end (PLAN 5.54, 11): text is what is
// before them, and the rest is as of brushroomIO. With a & the working
// directory does not stay, as the line returns before the text ends.
// brushExit tells the exit of the text that ran, as brushLine returns it.
let brushExited;
export async function brushLineIO(text, io, fixed = {}, bg = false) {
  brushExited = undefined;
  return roomIO("brushroom", "repl", 1, text, io, fixed, bg, null, (r) => {
    brushCarry(r);
    if (r.exit) brushExited = { exit: r.code };
    return r.exit;
  });
}
export const brushExit = () => brushExited;
export async function brushroom(file, line, text) {
  await brushroomIO(file, line, text, {});
}

// brush (PLAN 5.54, stage 2): the variables of the shell of brushroom, as
// brush.NAME, between its runs. See REFERENCE.md 10.
const BASH_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
function brushVars(name) {
  if (!BASH_NAME.test(name)) throw new TypeError(`brush: ${name} is not a name of a variable of bash`);
  if (brushRuns > 0) throw new TypeError("brush: a brushroom is running; await it first");
  const addon = loadBrush();
  if (!addon) throw new ShellError(`brush: ${NO_BRUSH}`, { status: 127, command: ["brush", name] });
  return addon;
}
const brushCall = (f) => {
  try {
    return f();
  } catch (e) {
    throw new TypeError(`brush: ${e.message}`);
  }
};
const fromBrush = (v) => {
  if (v == null) return undefined;
  if (v.kind === "string") return v.value;
  if (v.kind === "indexed") {
    const a = [];
    v.keys.forEach((k, i) => { a[Number(k)] = v.values[i]; });
    return a;
  }
  const o = Object.create(null);
  v.keys.forEach((k, i) => { o[k] = v.values[i]; });
  return o;
};
const toBrush = (name, x) => {
  const bad = () => new TypeError(`brush: ${name} takes a string, a number, or an array or a plain object of strings and numbers, not ${describe(x)}`);
  const item = (v) => {
    if (typeof v === "string") return v;
    if (typeof v === "number") return String(v);
    throw new TypeError(`brush: ${name}: an array or a plain object for brush takes strings and numbers, not ${describe(v)}`);
  };
  if (typeof x === "string" || typeof x === "number") return { kind: "string", value: item(x) };
  if (Array.isArray(x)) {
    const keys = Object.keys(x).filter((k) => /^(0|[1-9]\d*)$/.test(k));
    return { kind: "indexed", keys, values: keys.map((k) => item(x[k])) };
  }
  const proto = x !== null && typeof x === "object" ? Object.getPrototypeOf(x) : undefined;
  if (proto === Object.prototype || proto === null) {
    const keys = Object.keys(x);
    return { kind: "assoc", keys, values: keys.map((k) => item(x[k])) };
  }
  throw bad();
};
export const brush = new Proxy(Object.create(null), {
  get(_, name) {
    if (typeof name === "symbol") return undefined;
    const addon = brushVars(name);
    return fromBrush(brushCall(() => addon.get(name)));
  },
  set(_, name, value) {
    if (typeof name === "symbol") throw new TypeError("brush: a symbol is not a name of a variable of bash");
    const addon = brushVars(name);
    const v = toBrush(name, value);
    brushCall(() => addon.set(name, v));
    return true;
  },
  deleteProperty(_, name) {
    if (typeof name === "symbol") return true;
    const addon = brushVars(name);
    brushCall(() => addon.unset(name));
    return true;
  },
  has(_, name) {
    if (typeof name === "symbol") return false;
    const addon = brushVars(name);
    return brushCall(() => addon.get(name)) != null;
  },
  defineProperty() {
    throw new TypeError("brush: write brush.NAME = value");
  },
});
if (!("brush" in globalThis)) globalThis.brush = brush;

// The input of a child from a string, bytes, or the values of an iterable,
// a line each; then ends it. Stops when the child stops reading.
// A Readable gives its bytes as they are.
async function feedChild(stdin, x) {
  if (typeof x === "string" || x instanceof Uint8Array) {
    stdin.end(x);
    return;
  }
  const raw = isReadable(x);
  try {
    for await (const v of x) {
      if (stdin.destroyed || stdin.writableEnded) break;
      if (!stdin.write(raw ? v : `${v}\n`)) await new Promise((resolve) => { stdin.once("drain", resolve); stdin.once("close", resolve); });
    }
  } catch (e) {
    stdin.destroy();
    throw e;
  }
  if (!stdin.destroyed) stdin.end();
}
// Sends the bytes of the output of a child to a Writable (PLAN 5.51), at
// its pace, without ending it, as sendBytes does for `> ${res}` (5.36).
// Returns true if the Writable closed before it was ended, or failed,
// first (the page went away): the output is then closed, and bashroomIO
// stops the command.
function bytesTo(pipe, w) {
  return new Promise((resolve) => {
    const cut = () => w.errored || (w.destroyed && !w.writableEnded);
    const off = () => { w.off("close", gone); w.off("error", gone); };
    const gone = () => {
      if (!cut()) return;
      off();
      pipe.removeAllListeners("data");
      pipe.destroy();
      resolve(true);
    };
    w.on("close", gone);
    w.on("error", gone);
    if (cut()) return gone();
    pipe.on("data", (bytes) => {
      if (cut()) return gone();
      if (!w.write(bytes)) {
        pipe.pause();
        const go = () => { w.off("drain", go); pipe.resume(); };
        w.on("drain", go);
      }
    });
    const done = () => { off(); resolve(false); };
    pipe.on("end", done);
    pipe.on("close", done);
    pipe.on("error", done);
  });
}
// The chunks of a readable stream, read to its end first; the iterable has
// ready, a promise of the end.
function chunksOf(readable) {
  const ready = bytesOf(readable, true);
  const it = (async function* () {
    yield* await ready;
  })();
  it.ready = ready.then(() => {});
  return it;
}
// What is left of a Readable, then another.
async function* chainChunks(a, b) {
  yield* a;
  yield* b;
}
// All the bytes of a readable stream (its chunks, with list).
function bytesOf(readable, list = false) {
  return new Promise((resolve) => {
    const chunks = [];
    readable.on("data", (c) => chunks.push(c));
    readable.on("close", () => resolve(list ? chunks : Buffer.concat(chunks)));
  });
}
// The lines of a readable stream into a data stream, which is not closed.
// Returns true if its reader stopped first; the stream is then destroyed.
// The reading of the lines is not waited for after the reader stopped: it
// may not end when its stream is destroyed.
async function linesInto(readable, d) {
  let stop;
  const stopped = new Promise((resolve) => { stop = resolve; });
  d.onStop(() => {
    readable.destroy();
    stop();
  });
  const copy = (async () => {
    try {
      for await (const l of lines(readable)) await d.put(l);
    } catch (e) {
      if (!(e instanceof ReaderStopped) && !d.stopped) throw e;
    }
  })();
  await Promise.race([copy, stopped]);
  if (d.stopped) readable.destroy();
  return d.stopped;
}

// The aliases (PLAN 5.18): name -> {words, shown}. words are what replace
// the first word: strings (literal words) and Values; shown is the
// definition as alias prints it.
const aliases = new Map();
const BUILTIN_NAMES = new Set(["cd", "export", "exit", "wait", "jobs", "fg", "bg", "alias", "unalias", "builtin", "env", "bashroom"]);
const ALIAS_NAME = /^[^\s=/'"`$\\|&;<>()]+$/;
const quote = (s) => `'${s.replaceAll("'", "'\\''")}'`;
// A word as a shell would read it back: quoted unless it is plain (PLAN
// 5.25), for the commands that jobs, fg and bg show.
const shellWord = (w) => (/^[A-Za-z0-9_@%+=:,.\/-]+$/.test(w) ? w : quote(w));
function showValue(x) {
  if (typeof x === "function") return x.name || "(command function)";
  if (Array.isArray(x)) return `[${x.map(showValue).join(", ")}]`;
  return JSON.stringify(x) ?? String(x);
}

// Splits the text of `alias NAME=text` into words as a command line does:
// blanks, '...', "..." and \ (PLAN 5.18). A quoted word becomes a Value, as
// a quoted first word of a command line, so that no alias replaces it.
// Returns null for an unterminated quote.
function splitWords(text) {
  const words = [];
  let word = null;
  let quoted = false;
  const end = () => { if (word !== null) words.push(quoted ? new Value(word) : word); word = null; quoted = false; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (/\s/.test(c)) { end(); continue; }
    word ??= "";
    if (c === "'") {
      const e = text.indexOf("'", i + 1);
      if (e < 0) return null;
      word += text.slice(i + 1, e);
      quoted = true;
      i = e;
    } else if (c === '"') {
      let j = i + 1;
      for (; j < text.length && text[j] !== '"'; j++) {
        if (text[j] === "\\" && j + 1 < text.length && '$`"\\'.includes(text[j + 1])) j++;
        word += text[j];
      }
      if (j >= text.length) return null;
      quoted = true;
      i = j;
    } else if (c === "\\" && i + 1 < text.length) {
      word += text[++i];
      quoted = true;
    } else {
      word += c;
    }
  }
  end();
  return words;
}

async function runAlias(name, words, fail, print) {
  const shown = words.map((w) => (w instanceof Assign ? `${w.name}=\${${showValue(w.value)}}` : externalArgs([w]).join(" ")));
  const show = (n) => print(`alias ${n}=${aliases.get(n).shown}\n`);
  if (name === "unalias") {
    if (words.length === 0) throw fail("write unalias NAME...", 2, shown);
    if (words.some((w) => w instanceof Assign)) throw fail("write unalias NAME...", 2, shown);
    const missing = externalArgs(words).filter((n) => !aliases.delete(n));
    if (missing.length > 0) throw fail(`${missing.join(" ")}: not found`, 1, shown);
    return;
  }
  if (words.length === 0) {
    for (const n of [...aliases.keys()].sort()) await show(n);
    return;
  }
  const defs = [];
  const missing = [];
  for (const w of words) {
    let n, def;
    if (w instanceof Assign) {
      n = w.name;
      const x = w.value;
      if (w.byName && !isCommand(x)) throw fail(`-f ${n}: ${n} is ${typeof x === "function" ? "a function that is not a command function" : describe(x)}; alias -f takes command functions`, 2, shown);
      if (isCommand(x) || typeof x === "string") def = { words: [new Value(x)], shown: `\${${showValue(x)}}` };
      else if (Array.isArray(x) && x.length > 0) def = { words: x.map((e) => new Value(e)), shown: `\${${showValue(x)}}` };
      else throw fail(`${n}: the value is ${typeof x === "function" ? "a function that is not a command function" : describe(x)}; write a command function, an array or a string`, 2, shown);
    } else {
      const text = externalArgs([w])[0];
      const k = text.indexOf("=");
      if (k < 0) {
        if (aliases.has(text)) await show(text);
        else missing.push(text);
        continue;
      }
      n = text.slice(0, k);
      const list = splitWords(text.slice(k + 1));
      if (list === null) throw fail(`${n}: unterminated quote in ${quote(text.slice(k + 1))}`, 2, shown);
      if (list.length === 0) throw fail(`${n}: write the command after =`, 2, shown);
      def = { words: list, shown: quote(text.slice(k + 1)) };
    }
    if (!ALIAS_NAME.test(n)) throw fail(`'${n}': not a valid alias name`, 1, shown);
    if (BUILTIN_NAMES.has(n)) throw fail(`${n}: a built-in command cannot be an alias`, 1, shown);
    const head = def.words[0];
    if (BUILTIN_NAMES.has(head instanceof Value ? head.value : head)) throw fail(`${n}: an alias cannot run the built-in command ${head instanceof Value ? head.value : head}`, 1, shown);
    defs.push([n, def]);
  }
  for (const [n, def] of defs) aliases.set(n, def);
  if (missing.length > 0) throw fail(`${missing.join(" ")}: not found`, 1, shown);
}

// Runs one pipeline of a list: [words, redirs, rest] as run takes them.
// With sink, the `>$` of the pipeline (if it has one) goes into it.
async function runPipeline(file, line, args, sink = null) {
  const [words, redirs, rest] = await expandPatterns(file, line, args);
  if (words[0] instanceof Builtin && words[0].name !== "env" && redirs.length === 0 && rest.length === 0) return runBuiltin(file, line, words[0], words.slice(1));
  return execute(await prepare(file, line, [[words, redirs], ...rest], sink));
}

// A pattern word (PLAN 5.29): fn is the command function glob in the scope
// of the line, pattern the word with \ before its quoted characters, and
// text the word as written.
class Pattern {
  constructor(fn, pattern, text) { this.fn = fn; this.pattern = pattern; this.text = text; }
}
export const pattern = (fn, p, text) => new Pattern(fn, p, text);

// A bare word joined with ${...} (PLAN 5.36): parts are text and Values.
// One string, as `a${x}b` gives; an array is an error, as it would be
// split in bash.
function joinText(file, line, parts, text, put = (x) => x) {
  return parts.map((p) => {
    if (!(p instanceof Value)) return p;
    if (Array.isArray(p.value)) throw new TypeError(`${file}:${line}: ${text}: a value joined with text in a word cannot be an array; join it (\${a.join(" ")}), or give it as a word of its own`);
    // A promise is most often an await forgotten (S9's review, #107).
    if (typeof p.value?.then === "function") throw new TypeError(`${file}:${line}: ${text}: a value joined with text in a word cannot be a promise; write \${await ...}`);
    return put(String(p.value));
  }).join("");
}
export const joined = (file, line, parts, text) => joinText(file, line, parts, text);
// The home for a `~` at the start of a word (PLAN 5.43): HOME, or
// homedir() without it, as for cd with no argument. On Windows, in the form
// C:/Users/..., also from the HOME of Git Bash (/c/Users/...). Worked out
// once for each value of HOME, since windowsPath may run cygpath.
let homeFor = null;
let homeIs = "";
export function home() {
  const h = process.env.HOME ?? homedir();
  if (h !== homeFor) {
    homeFor = h;
    homeIs = windows ? windowsPath(h).replaceAll("\\", "/") : h;
  }
  return homeIs;
}
// The same with a wildcard written outside quotes: a pattern word, where
// the values are text (with \ before their wildcards). On Windows, a \ in
// a value is a /, as a path of tmpdir() and join() has it: glob takes \
// for an escape (S9's review, shima3/shljs#107).
const valueInPattern = (x) => escapePattern(windows ? x.replaceAll("\\", "/") : x);
export const joinedPattern = (fn, file, line, parts, text) => new Pattern(fn, joinText(file, line, parts, text, valueInPattern), text);

// The names of a pattern word: what glob puts, when it returns 0.
async function globWord(file, line, p) {
  if (!isCommand(p.fn)) {
    throw new TypeError(`${file}:${line}: glob is ${typeof p.fn === "function" ? "a function that is not a command function" : describe(p.fn)}; it expands ${p.text}, and must be a command function (as those of "shljs/glob")`);
  }
  const names = [];
  const items = [[null, () => [[new Value(p.fn), p.pattern], [{ fd: 1, op: ">$" }]]]];
  try {
    await capture(file, line, items, { count: Infinity, assign: (v) => names.push(...v.map(String)) });
  } catch (e) {
    if (!(e instanceof ShellError)) throw e;
    throw new ShellError(`glob ${p.text}: exit status ${e.status}`, { status: e.status, command: ["glob", p.pattern], file, line });
  }
  return names;
}

// The words and redirections of a pipeline with its pattern words expanded
// (PLAN 5.29): a word becomes its names, and the file of a redirection must
// be one name.
async function expandPatterns(file, line, [words, redirs = [], rest = []]) {
  const has = (st) => st[0].some((w) => w instanceof Pattern) || (st[1] ?? []).some((r) => r.target instanceof Pattern);
  const stages = [[words, redirs], ...rest];
  if (!stages.some(has)) return [words, redirs, rest];
  const out = [];
  for (const [ws, rs = []] of stages) {
    const ws2 = [];
    for (const w of ws) {
      if (w instanceof Pattern) ws2.push(...await globWord(file, line, w));
      else ws2.push(w);
    }
    const rs2 = [];
    for (const r of rs) {
      if (!(r.target instanceof Pattern)) { rs2.push(r); continue; }
      const names = await globWord(file, line, r.target);
      if (names.length !== 1) throw new ShellError(`${r.target.text}: ambiguous redirect`, { status: 1, command: ["glob", r.target.pattern], file, line });
      rs2.push({ ...r, target: names[0] });
    }
    if (ws2.length === 0) throw new ShellError(`${ws.find((w) => w instanceof Pattern).text}: no command is left after glob`, { status: 1, command: [], file, line });
    out.push([ws2, rs2]);
  }
  return [out[0][0], out[0][1], out.slice(1)];
}

// Whether a pipeline ([words, redirs, rest] as run takes them) has `>$`.
const hasCapture = ([, redirs = [], rest = []]) => [redirs, ...rest.map((r) => r[1] ?? [])].some((rs) => rs.some((r) => r.op === ">$"));

// A command line with `>$` (PLAN 5.11), run as a list (items as list takes
// them) and waited for. into tells where the output goes:
// - {set}: `>$ name`. A new data stream goes into the name at once, through
//   set(stream); the line waits; the stream is closed when the pipeline
//   that has `>$` ends (or when the list ends, if that pipeline did not
//   run), and a failure is thrown at the line, not to the reader.
// - {count, assign}: `>$ [pattern]`. The output is read as the
//   destructuring of JavaScript reads an iterable: count values (Infinity
//   with `...`); if more come, the reader stops, which stops the writer
//   (not a failure, PLAN 3.4, 3.8). When the
//   pipeline ends, even if it failed, assign(values) puts them into the
//   names, before the rest of the list runs; if it did not run, nothing is
//   put.
export async function capture(file, line, items, into) {
  const s = new DataStream();
  let reading = null;
  let values = null;
  if (into.set) {
    into.set(s);
  } else {
    values = [];
    // The reader stops when a value comes after those it takes, not as soon
    // as it has them: a writer that ends after the last of them is not
    // stopped, and its status counts (`grep -c` writes 0 and fails). This
    // is how a pipe stops a writer with SIGPIPE.
    reading = (async () => {
      for await (const x of s) {
        if (values.length >= into.count) break;
        values.push(x);
      }
    })();
  }
  const captured = async () => {
    s.close();
    if (reading) {
      await reading.catch(() => {});
      into.assign(values);
    }
  };
  try {
    await list(file, line, items, s, captured);
  } catch (e) {
    if (e instanceof JobStopped) {
      // Ctrl-Z (PLAN 5.11): a name keeps its stream, which the job writes
      // to when it goes on; a pattern gets nothing, and its writer stops.
      if (into.set) Promise.resolve(e.job.done).then(() => s.close(), () => s.close());
      else s.cancel();
      throw e;
    }
    end();
    throw e;
  }
  end();
  // If the pipeline with `>$` did not run: a name gets an empty stream, and
  // a pattern nothing.
  function end() {
    if (into.set) s.close();
    else if (!s.closed) s.cancel();
  }
}

// Runs a list of pipelines (PLAN 5.4): items are [op, pipeline], op being
// null, "&&", "||" or ";" before it, and pipeline a function that gives the
// arguments of the pipeline. As in bash with `set -e`: in an and-or list
// (between `;`), `a && b` runs b only if a succeeded, and `a || b` only if a
// failed; a failure throws only if it is the last pipeline of the and-or
// list. Only a ShellError counts as a failure; other errors go on.
// With sink, the output of the pipeline that has `>$` goes into it, and
// captured() is awaited when that pipeline has ended, whether it failed or
// not, unless Ctrl-Z stopped it (PLAN 5.11).
export async function list(file, line, items, sink = null, captured = null) {
  let failed = false;
  for (let k = 0; k < items.length; k++) {
    const [op, pipeline] = items[k];
    if (op === ";") failed = false;
    else if (op === "&&" && failed) continue;
    else if (op === "||" && !failed) continue;
    const lastOfAndOr = k === items.length - 1 || items[k + 1][0] === ";";
    const args = pipeline();
    const capturing = sink !== null && hasCapture(args);
    try {
      try {
        await runPipeline(file, line, args, capturing ? sink : null);
      } catch (e) {
        if (capturing && captured && !(e instanceof JobStopped)) await captured();
        throw e;
      }
      if (capturing && captured) await captured();
      failed = false;
    } catch (e) {
      if (!(e instanceof ShellError) || lastOfAndOr) throw e;
      failed = true;
    }
  }
}

// Starts a list with `&` and goes on at once (PLAN 3.8, 5.4). With set, the
// line has `>$ name`: a new data stream goes into the name at once, and is
// closed when the pipeline that has `>$` ends; wait waits for the list, and
// gets its failure, as for any `&` (PLAN 5.11).
export function background(file, line, items, text = "", set = null) {
  const entry = { error: null };
  let go = () => list(file, line, items);
  if (set) {
    const s = new DataStream();
    set(s);
    go = () => list(file, line, items, s, () => s.close()).finally(() => s.close());
  }
  // A list with `&` has a working directory of its own (PLAN 5.21).
  const dir = cwd();
  const run = () => cwdStore.run({ dir }, go);
  if (!jobControl) {
    entry.done = run().then(() => {}, (e) => { entry.error = e; });
    jobs.push(entry);
    return;
  }
  // With job control, the list is a job, which jobs, fg and bg know.
  const job = new Job(`${text} &`, entry);
  entry.job = job;
  job.add();
  process.stderr.write(`[${job.id}] ${job.text}\n`);
  job.done = jobStore.run(job, run);
  entry.done = job.done.then(() => {}, (e) => { entry.error = e; });
  job.watch();
  jobs.push(entry);
}

// Job control (PLAN 4.4, 5.7): in the interactive mode from a terminal, the
// external commands of each pipeline run through the helper shljs-job, in
// a process group that gets the terminal.

let jobControl = null;
// The job of a `&` list, while it runs.
const jobStore = new AsyncLocalStorage();
const STOPPED = Symbol("stopped");

export function enableJobControl(helper) {
  jobControl = { helper };
  // ShlJS does not stop with the jobs, nor when it uses the terminal from
  // the background.
  for (const s of ["SIGTSTP", "SIGTTIN", "SIGTTOU"]) process.on(s, () => {});
}

// What a pipeline throws when Ctrl-Z stops it: the input ends; fg goes on.
export class JobStopped extends Error {
  constructor(job) {
    super(`[${job.id}]+  Stopped  ${job.text}`);
    this.name = "JobStopped";
    this.job = job;
  }
}

const table = new Map(); // id -> Job
// The current job (`+` in jobs, the one of fg and bg without %N): the one
// that started or stopped last.
let clock = 0;
const current = () => [...table.values()].reduce((a, j) => (a && a.touched > j.touched ? a : j), null);

class Job {
  constructor(text, entry = null) {
    this.text = text;
    this.entry = entry; // in jobs, for wait (a `&` list)
    this.id = null;
    this.state = "running";
    this.front = entry === null;
    this.controls = new Set(); // the channels to the helpers that run
    this.waiters = [];
    this.waited = false;
    this.done = null;
    this.touched = 0;
  }

  add() {
    if (this.id === null) {
      this.id = Math.max(0, ...table.keys()) + 1;
      table.set(this.id, this);
    }
    this.touched = ++clock;
  }

  stopped() {
    this.state = "stopped";
    this.touched = ++clock;
    // A job behind stops when it reads the terminal (SIGTTIN).
    if (!this.front && this.id !== null) process.stderr.write(`\n[${this.id}]+  Stopped  ${this.text}\n`);
    const waiters = this.waiters;
    this.waiters = [];
    for (const f of waiters) f();
  }

  nextStop() {
    return new Promise((resolve) => this.waiters.push(resolve));
  }

  cont(front) {
    this.state = "running";
    this.front = front;
    for (const c of this.controls) c.write(front ? "fg\n" : "bg\n");
  }

  // When the job ends and fg does not wait for it: tell, and forget it.
  watch() {
    this.done.then(() => "Done", (e) => (e instanceof ShellError ? `Exit ${e.status}` : "Failed")).then((how) => {
      if (this.waited) return;
      table.delete(this.id);
      // Told here, so not again when ShlJS ends.
      if (this.entry) {
        const k = jobs.indexOf(this.entry);
        if (k >= 0) jobs.splice(k, 1);
      }
      process.stderr.write(`[${this.id}]+  ${how}  ${this.text}\n`);
    });
  }
}

// Plans an external command of a pipeline for the helper: its descriptors
// as the helper's arguments, a pipe of the helper's stdio for a data
// stream or an iterable.
function planExternal(plan, stage, input, out, err, owned) {
  const slot = (x, k) => {
    if (x === "inherit") return String(k);
    if (x.os || x.pipe) return "p";
    plan.stdio.push(x.fd !== undefined ? x.fd : "pipe");
    return String(plan.stdio.length - 1);
  };
  const io = [slot(input, 0), slot(out, 1)];
  io.push(err === out || (err.sink && err.sink === out.sink) ? "o" : slot(err, 2));
  let resolve;
  const done = new Promise((r) => { resolve = r; });
  plan.stages.push({ stage, io, input, out, err, owned, resolve });
  return { child: { stdout: { destroy() {} } }, done };
}

const ERRNO = { 2: "ENOENT", 13: "EACCES" };
const SIGNALS = Object.fromEntries(Object.entries(constants.signals).map(([name, n]) => [n, name]));

// What the helper tells of a stage: cN, sN or eN.
function decode(status) {
  if (!status) return { error: new Error("the job control helper failed") };
  const n = Number(status.slice(1));
  if (status[0] === "c") return { code: n, signal: null };
  if (status[0] === "s") return { code: null, signal: SIGNALS[n] ?? `signal ${n}` };
  const error = new Error(`errno ${n}`);
  error.code = ERRNO[n];
  return { error };
}

// Starts the helper for the planned stages; without a job, only to join
// them by OS pipes (PLAN 5.15).
function startPlan(plan, job, front) {
  const args = !job ? ["--pipes"] : front || job.front ? ["--fg"] : [];
  // The helper runs in the working directory of the stage (PLAN 5.21). A
  // command of env -C elsewhere, or of env -i or -u, which the helper does
  // not know, runs through sh: cd, then exec env.
  const base = cwdStore.getStore() ? cwd() : null;
  for (const e of plan.stages) {
    const st = e.stage;
    const dir = st.cwd ?? base;
    const sets = { ...(dir !== null && !st.clear ? { PWD: dir } : {}), ...st.env };
    let words = [st.name, ...st.args];
    if ((st.cwd && st.cwd !== base) || st.clear || st.unset?.length) {
      const env = ["env", ...(st.clear ? ["-i"] : []), ...(st.unset ?? []).flatMap((n) => ["-u", n]), ...Object.entries(sets).map(([n, v]) => `${n}=${v}`)];
      words = ["sh", "-c", 'cd -- "$0" || exit 126; exec "$@"', dir ?? ".", ...env, ...words];
    } else {
      for (const [name, value] of Object.entries(sets)) args.push("-e", `${name}=${value}`);
    }
    // (One by one: a spread of many words overflows the stack.)
    for (const w of [...e.io, String(words.length)]) args.push(w);
    for (const w of words) args.push(w);
  }
  let child;
  try {
    child = spawn(plan.pipes ?? jobControl.helper, args, { stdio: plan.stdio, ...(base === null ? {} : { cwd: base }) });
  } catch (e) {
    if (!TOO_LONG.has(e.code)) throw e;
    // The stage with the most words, as the one that made it too long.
    const st = plan.stages.map((x) => x.stage).reduce((a, b) => (b.args.length > a.args.length ? b : a));
    throw tooLong(st.name, st.where);
  }
  const channel = child.stdio[3];
  job?.controls.add(channel);
  let statuses = null;
  createInterface({ input: channel }).on("line", (l) => {
    if (l === "stopped") job.stopped();
    else if (l.startsWith("exit ")) {
      statuses = l.slice(5).split(" ");
      if (statuses.includes(`s${constants.signals.SIGINT}`)) plan.onInterrupt?.();
    }
  });
  const exited = new Promise((resolve) => {
    child.on("error", () => resolve(null));
    child.on("close", () => {
      job?.controls.delete(channel);
      resolve(statuses);
    });
  });
  plan.stages.forEach((e, k) => {
    const work = [];
    let inputError = null;
    if (e.input.source) {
      const pipe = child.stdio[Number(e.io[0])];
      work.push(feed(pipe, e.input.source).catch((error) => { inputError = error; pipe.destroy(); }));
    }
    // A data stream ends when the pipe does (the command and those that
    // share the pipe have ended).
    if (e.out.sink) {
      work.push(drain(child.stdio[Number(e.io[1])], e.out.sink).then(() => { if (e.out.close) e.out.sink.close(); }));
    }
    if (e.err.sink && e.io[2] !== "o") work.push(drain(child.stdio[Number(e.io[2])], e.err.sink));
    e.resolve((async () => {
      const all = await exited;
      await Promise.all(work);
      if (e.input.source instanceof DataStream && e.owned.has(e.input.source)) e.input.source.cancel();
      return { ...decode(all?.[k]), inputError };
    })());
  });
}

async function runJobBuiltin(name, args, fail, print) {
  // Without job control, the three fail alike (shima3/shljs#7).
  if (!jobControl) throw fail("no job control (the interactive mode from a terminal, with the helper built)", 1, args);
  if (name === "jobs") {
    if (args.length > 0) throw fail("arguments are not supported", 2, args);
    const last = current();
    for (const [id, job] of [...table].sort((a, b) => a[0] - b[0])) {
      await print(`[${id}]${job === last ? "+" : " "}  ${job.state === "stopped" ? "Stopped" : "Running"}  ${job.text}\n`);
    }
    return;
  }
  if (args.length > 1) throw fail("too many arguments", 2, args);
  const m = args.length === 0 ? null : /^%?(\d+)$/.exec(args[0]);
  if (args.length === 1 && !m) throw fail(`${args[0]}: write %N, the number of a job`, 2, args);
  const job = m ? table.get(Number(m[1])) : current();
  if (!job) throw fail(`${args[0] ?? "current"}: no such job`, 1, args);
  if (name === "bg") {
    if (job.state !== "stopped") throw fail(`job ${job.id} already runs`, 1, args);
    job.cont(false);
    process.stderr.write(`[${job.id}]+  ${job.text}${job.text.endsWith("&") ? "" : " &"}\n`);
    return;
  }
  // fg: in front, and wait for it.
  process.stderr.write(`${job.text.replace(/ &$/, "")}\n`);
  job.waited = true;
  if (job.entry) {
    const k = jobs.indexOf(job.entry);
    if (k >= 0) jobs.splice(k, 1);
  }
  job.cont(true);
  const stop = job.nextStop().then(() => STOPPED);
  if ((await Promise.race([job.done.then(() => null, () => null), stop])) === STOPPED) {
    job.waited = false;
    throw new JobStopped(job);
  }
  table.delete(job.id);
  await job.done;
}
