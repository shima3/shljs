// The browser runtime of ShlJS, a prototype (docs/PLAN-ja.md 5.24): what the
// transpiled code calls in a page, with the names and arguments of the
// runtime of Node.js (src/runtime.js). The page code, command functions
// included, runs in the browser; the external commands run on the server
// (src/server.js), which gets each run of external commands of a pipeline in
// one request and sends back the lines of their output.
//
// Not in the prototype (errors): a command function or the values of `<$`
// as the input of an external command, a file redirection of a command
// function, aliases and job control.

const RUN = "/shljs/run";

// The error of a command that failed (PLAN 3.8).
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

// What `put` throws when the reader of a data stream has stopped (PLAN 3.4).
export class ReaderStopped extends Error {
  constructor() {
    super("the reader of the data stream stopped reading");
    this.name = "ReaderStopped";
  }
}

export class Interrupted extends Error {
  constructor() {
    super("interrupted");
    this.name = "Interrupted";
  }
}

// Lets other tasks run, as setImmediate does in Node.js (setTimeout would
// wait 4 ms when nested).
const channel = new MessageChannel();
const waiting = [];
channel.port1.onmessage = () => waiting.shift()?.();
const yieldNow = () => new Promise((resolve) => { waiting.push(resolve); channel.port2.postMessage(0); });

// A data stream (PLAN 3.4), as in src/runtime.js.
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
    return yieldNow();
  }

  close(error = null) {
    if (this.#closed) return;
    this.#closed = true;
    this.#error = error;
    this.#wake();
  }

  cancel() {
    if (this.#stopped) return;
    this.#stopped = true;
    this.#queue = [];
    const fs = this.#onStop;
    this.#onStop = [];
    for (const f of fs) f();
    this.#wake();
  }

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

const COMMAND = Symbol("shljs.command");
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

// A bare word joined with ${...} (PLAN 5.36), as runtime.js joins it.
export function joined(file, line, parts, text) {
  return parts.map((p) => {
    if (!(p instanceof Value)) return p;
    if (Array.isArray(p.value)) throw new TypeError(`${file}:${line}: ${text}: a value joined with text in a word cannot be an array; join it (\${a.join(" ")}), or give it as a word of its own`);
    if (typeof p.value?.then === "function") throw new TypeError(`${file}:${line}: ${text}: a value joined with text in a word cannot be a promise; write \${await ...}`);
    return String(p.value);
  }).join("");
}

class Named {
  constructor(name, fn) { this.name = name; this.fn = fn; }
}
export const named = (name, fn) => new Named(name, fn);

class Lookup {
  constructor(name, spaces) { this.name = name; this.spaces = spaces; }
}
export const lookup = (name, spaces) => new Lookup(name, spaces);

class Builtin {
  constructor(name) { this.name = name; }
}
export const builtin = (name) => new Builtin(name);
class Assign {
  constructor(name, value) { this.name = name; this.value = value; }
}
export const assign = (name, value) => new Assign(name, value instanceof Value ? value.value : value);

// The state of the page (PLAN 5.14): the copy of the environment and the
// working directory, which go with each request. The first values come
// from the server once, before the page code runs.
const first = await (await fetch("/shljs/env")).json();
// The version of the ShlJS of the server that served this runtime (PLAN
// 5.39).
export const version = first.version;
const store = { ...first.env };
const env = new Proxy(store, {
  set(target, name, value) { target[name] = String(value); return true; },
  defineProperty(target, name, d) {
    return Reflect.defineProperty(target, name, "value" in d ? { ...d, value: String(d.value) } : d);
  },
});
if (!("env" in globalThis)) globalThis.env = env;
let dir = first.cwd;
// The working directory, as the page sees it ("/" is the root of the server).
export const cwd = () => dir;

const isIterable = (x) => x != null && typeof x !== "string" &&
  (typeof x[Symbol.iterator] === "function" || typeof x[Symbol.asyncIterator] === "function");

function describe(x) {
  if (x === null) return "null";
  if (Array.isArray(x)) return "an array";
  return typeof x === "object" ? "an object" : `a ${typeof x}`;
}

function externalArgs(words) {
  const args = [];
  for (const w of words) {
    if (!(w instanceof Value)) args.push(String(w));
    else if (Array.isArray(w.value)) for (const x of w.value) args.push(String(x));
    else args.push(String(w.value));
  }
  return args;
}

const notHere = (file, line, what) => new TypeError(`${file}:${line}: ${what} does not work in the browser runtime yet (PLAN 5.24)`);

// The value of each word as it goes to the server, before it is split into
// words (PLAN 5.26): a string, or the strings of an array.
const templateWord = (w) => {
  if (!(w instanceof Value)) return String(w);
  return Array.isArray(w.value) ? w.value.map(String) : String(w.value);
};

// Works out one command of a pipeline. io[0] is "inherit" or {source}; io[1]
// is "inherit" or {sink}. The file redirections of an external command go to
// the server, in redirs, with k, their place among those of the command line
// (PLAN 5.26). at is {item, stage}: the pipeline in the line and the stage
// in it, by which the server finds the template of the command.
function prepareStage(file, line, words, redirs, capture, at) {
  if (words[0] instanceof Named) {
    const { name, fn } = words[0];
    if (isCommand(fn)) words = [new Value(fn), ...words.slice(1)];
    else throw new TypeError(`${file}:${line}: ${name} is ${typeof fn === "function" ? "a function that is not a command function" : describe(fn)}; define it with function$, or mark it with command() from "shljs"`);
  } else if (words[0] instanceof Lookup) {
    const { name, spaces } = words[0];
    const fn = spaces.map((ns) => ns[name]).find(isCommand);
    words = [fn ? new Value(fn) : name, ...words.slice(1)];
  }
  const first = words[0];
  let name;
  let fn = null;
  if (first instanceof Builtin) {
    // A built-in in a pipeline or with a redirection: what it shows goes to
    // its output (PLAN 5.21).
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
    else if (typeof first.value === "function") throw new TypeError(`${file}:${line}: ${first.value.name || "the function"} is not a command function; define it with function$, or mark it with command() from "shljs"`);
    else throw new TypeError(`${file}:${line}: the command \${...} is ${describe(first.value)}, not a string or a command function`);
  } else {
    name = first;
  }
  const args = fn ? words.slice(1).map((w) => (w instanceof Value ? w.value : w)) : externalArgs(words.slice(1));
  const template = fn ? null : [name, ...words.slice(1).map(templateWord)];
  const where = { command: [name, ...(fn ? [] : args)], file, line };
  const io = { 0: "inherit", 1: "inherit" };
  const server = [];
  const env = {};
  const bad = (msg) => new TypeError(`${file}:${line}: ${msg}`);
  let k = -1;
  for (const r of redirs) {
    const t = r.target instanceof Value ? r.target.value : r.target;
    if (r.op !== "env") k++;
    if (r.op === "env") {
      if (fn) throw bad(`NAME=value works only for an external command; ${name} is a command function`);
      env[r.name] = String(t);
    } else if (r.op === ">$") {
      io[1] = { sink: capture };
    } else if ((r.op === "<" || r.op === "<$") && isIterable(t)) {
      io[0] = { source: t };
    } else if (r.op === ">" && t instanceof DataStream && r.fd === 1) {
      io[1] = { sink: t };
    } else if (typeof t === "string" && (r.op === "<" || r.op === ">" || r.op === ">>")) {
      if (fn) throw notHere(file, line, `a file redirection of a command function (${name})`);
      server.push({ k, fd: r.fd, op: r.op, target: t });
      if (r.fd === 1) io[1] = "inherit";
      if (r.fd === 0) io[0] = "inherit";
    } else if (r.op === ">&") {
      if (fn) throw bad(`'2>&1' works only for an external command; ${name} is a command function`);
      server.push({ k, fd: 2, op: ">&" });
    } else {
      throw bad(`'${r.op}' does not take ${describe(t)}`);
    }
  }
  return { name, args, fn, template, at, io, server, env, where, fileIn: server.some((r) => r.fd === 0), fileOut: server.some((r) => r.fd === 1) };
}

// The output of the page with no redirection: the console.
const consoleSink = () => {
  const s = new DataStream();
  (async () => { for await (const l of s) console.log(l); })();
  return s;
};

// Starts a command function.
function startFunction(stage, source, sink, closeSink) {
  const done = (async () => {
    let result;
    try {
      const status = await stage.fn(stage.args, source, sink);
      if (status !== undefined && (typeof status !== "number" || !Number.isInteger(status))) {
        result = { error: new TypeError(`${stage.where.file}:${stage.where.line}: the command function ${stage.name} returned ${describe(status)}, not an exit status (an integer)`), thrown: true };
      } else {
        result = { status: status ?? 0 };
      }
    } catch (e) {
      if (e instanceof ReaderStopped) result = { status: 0 };
      else result = { error: e, thrown: true };
    }
    if (closeSink) sink.close();
    if (source instanceof DataStream) source.cancel();
    return [result];
  })();
  return done;
}

// Until when the page sends no request to run commands: the server said it
// sent too many (429), and to wait (PLAN 5.27). Every request of the page
// waits, so that they keep their order.
let pause = Promise.resolve();
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Sends the request to run commands, again after the time that the server
// asks for, while it answers 429.
async function post(body, signal) {
  for (;;) {
    await pause;
    const res = await fetch(RUN, { method: "POST", headers: { "content-type": "application/json" }, body, signal });
    if (res.status !== 429) return res;
    await res.body?.cancel();
    const wait = Number(res.headers.get("retry-after"));
    pause = sleep((Number.isFinite(wait) && wait > 0 ? wait : 1) * 1000);
  }
}

// Asks the server to run stages, external commands that follow each other
// in a pipeline, and puts the lines of their output into sink. Resolves to
// the result of each.
function startServer(file, line, stages, sink, closeSink) {
  const ctrl = new AbortController();
  let stopped = false;
  sink.onStop(() => { stopped = true; ctrl.abort(); });
  const request = {
    file, line, cwd: dir,
    env: Object.assign({}, ...stages.map((s) => s.env)),
    stages: stages.map((s) => ({ ...s.at, words: s.template, redirs: s.server })),
  };
  // Only what the page set, of the names that the server takes, goes with
  // them (PLAN 5.14, takeEnv): a name that the page keeps for itself does
  // not make the server refuse its commands (M1's review, shima3/shljs#53).
  // NAME=value before a command goes as it is, and the server checks it.
  for (const n of first.takeEnv) {
    if (n !== "PWD" && n !== "OLDPWD" && n in store && (!(n in first.env) || store[n] !== first.env[n])) request.env[n] ??= store[n];
  }
  const done = (async () => {
    let end = null;
    try {
      const res = await post(JSON.stringify(request), ctrl.signal);
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let rest = "";
      for (let done = false; !done;) {
        const next = await reader.read();
        done = next.done;
        // The last line may have no newline (a refusal is one JSON value).
        const parts = (rest + (next.value ?? "")).split("\n");
        rest = done ? "" : parts.pop();
        for (const p of parts) {
          if (!p) continue;
          const x = JSON.parse(p);
          if ("out" in x) {
            try {
              await sink.put(x.out);
            } catch {
              stopped = true;
              ctrl.abort();
            }
          } else if ("err" in x) {
            console.error(x.err);
          } else if ("end" in x) {
            end = x.end;
          }
        }
      }
    } catch (e) {
      if (!stopped) end = { error: e.message };
    }
    if (closeSink) sink.close();
    const n = stages.length;
    // A reader that stopped stops the writers, which is not a failure.
    if (stopped || end?.status === 0) return stages.map(() => ({ status: 0 }));
    if (end?.denied) return stages.map((s, k) => (k === n - 1 ? { status: 126, message: end.denied } : { status: 0 }));
    if (!end || end.error) return stages.map((s, k) => (k === n - 1 ? { error: new TypeError(`${file}:${line}: the server: ${end?.error ?? "no answer"}`), thrown: true } : { status: 0 }));
    const statuses = end.statuses?.length === n ? end.statuses : stages.map((s, k) => (k === n - 1 ? end.status : 0));
    let last = -1;
    statuses.forEach((x, k) => { if (x !== 0) last = k; });
    return statuses.map((status, k) => (k === last ? { status, signal: end.signal, message: end.message } : { status }));
  })();
  return done;
}

async function execute(file, line, stages) {
  // The parts of the pipeline: a command function each, or the external
  // commands that follow each other, which go to the server together.
  const parts = [];
  for (const s of stages) {
    const prev = parts.at(-1);
    if (!s.fn && prev && !prev.fn && !prev.stages.at(-1).fileOut) prev.stages.push(s);
    else parts.push({ fn: s.fn !== null, stages: [s] });
  }
  // Check what the prototype cannot do before anything starts.
  parts.forEach((p, k) => {
    const s = p.stages[0];
    if (p.fn) return;
    if (s.io[0] !== "inherit") throw notHere(file, line, `the values of '<$' as the input of an external command (${s.name})`);
    if (k > 0 && !s.fileIn) throw notHere(file, line, `a command function piped into an external command (${s.name})`);
  });
  const running = [];
  let input = null; // the data stream from the part before
  parts.forEach((p, k) => {
    const last = p.stages.at(-1);
    const next = parts[k + 1];
    let sink;
    let close;
    if (next) {
      sink = new DataStream();
      close = true;
    } else if (last.io[1] !== "inherit") {
      sink = last.io[1].sink;
      close = false;
    } else {
      sink = consoleSink();
      close = true;
    }
    if (p.fn) {
      const s = p.stages[0];
      let source = input ?? [];
      if (s.io[0] !== "inherit") {
        if (input) input.cancel();
        source = s.io[0].source;
      }
      running.push(startFunction(s, source, sink, close));
    } else {
      if (input) input.cancel();
      running.push(startServer(file, line, p.stages, sink, close));
    }
    input = next ? sink : null;
  });
  const results = (await Promise.all(running)).flat();
  const thrown = results.find((r) => r.thrown);
  if (thrown) throw thrown.error;
  let failed = -1;
  results.forEach((r, k) => { if (r.status !== 0) failed = k; });
  if (failed < 0) return;
  const r = results[failed];
  const statuses = results.map((x) => x.status);
  throw new ShellError(r.message ?? `${stages[failed].name}: exit status ${r.status}`, {
    status: r.status, signal: r.signal ?? null, command: stages[failed].where.command, file, line, statuses,
  });
}

function runPipeline(file, line, [words, redirs = [], rest = []], sink = null, item = 0) {
  if (words[0] instanceof Builtin && redirs.length === 0 && rest.length === 0) return runBuiltin(file, line, words[0], words.slice(1));
  const stages = [[words, redirs], ...rest].map(([w, r = []], stage) => prepareStage(file, line, w, r, sink, { item, stage }));
  return execute(file, line, stages);
}

export async function run(file, line, words, redirs = [], rest = []) {
  await runPipeline(file, line, [words, redirs, rest]);
}

const hasCapture = ([, redirs = [], rest = []]) => [redirs, ...rest.map((r) => r[1] ?? [])].some((rs) => rs.some((r) => r.op === ">$"));

// `>$` (PLAN 5.11), as in src/runtime.js.
export async function capture(file, line, items, into) {
  const s = new DataStream();
  let reading = null;
  let values = null;
  if (into.set) {
    into.set(s);
  } else {
    values = [];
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
  } finally {
    if (into.set) s.close();
    else if (!s.closed) s.cancel();
  }
}

// A list of pipelines (PLAN 5.4), as in src/runtime.js.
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
        await runPipeline(file, line, args, capturing ? sink : null, k);
      } catch (e) {
        if (capturing && captured) await captured();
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

// The lists started with `&` that wait has not waited for.
const jobs = [];

export function background(file, line, items, text = "", set = null) {
  const entry = { error: null };
  let go = () => list(file, line, items);
  if (set) {
    const s = new DataStream();
    set(s);
    go = () => list(file, line, items, s, () => s.close()).finally(() => s.close());
  }
  entry.done = go().then(() => {}, (e) => { entry.error = e; });
  jobs.push(entry);
}

const word = (w) => (w instanceof Value ? String(w.value) : String(w));

// The built-in commands that the browser runtime has: cd, export, wait and
// env (to show the environment).
async function runBuiltin(file, line, b, words, print = (text) => console.log(text.replace(/\n$/, ""))) {
  const where = { command: [b.name], file, line };
  switch (b.name) {
    case "cd": {
      const to = words.length === 0 ? "/" : word(words[0]);
      const res = await fetch("/shljs/cd", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cwd: dir, dir: to }) });
      const x = await res.json();
      if (x.error) throw new ShellError(`cd: ${to}: ${x.error}`, { status: 1, ...where });
      env.OLDPWD = dir;
      dir = x.cwd;
      env.PWD = dir;
      return;
    }
    case "export": {
      for (const w of words) {
        if (w instanceof Assign) { env[w.name] = w.value; continue; }
        const text = word(w);
        const k = text.indexOf("=");
        if (k > 0) env[text.slice(0, k)] = text.slice(k + 1);
      }
      return;
    }
    case "wait": {
      const waited = jobs.splice(0);
      await Promise.all(waited.map((j) => j.done));
      const failed = waited.find((j) => j.error);
      if (failed) throw failed.error;
      return;
    }
    case "env": {
      if (words.length > 0) throw notHere(file, line, "env with options or a command");
      await print(Object.entries(store).map(([n, x]) => `${n}=${x}\n`).join(""));
      return;
    }
    default:
      throw notHere(file, line, `the built-in command ${b.name}`);
  }
}
