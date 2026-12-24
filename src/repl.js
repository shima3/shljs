// The interactive mode of ShlJS (PLAN 3.12, 5.6): Node.js's repl, with each
// input transpiled before it is evaluated. A line of `$` alone switches
// between the JavaScript mode (prompt "> ") and the shell mode (prompt "$ "),
// where a command line needs no `$ `. Before the first prompt, it runs the rc
// file (PLAN 5.20).

import repl from "node:repl";
import { createInterface } from "node:readline";
import { accessSync, constants, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, isAbsolute, join } from "node:path";
import { PassThrough } from "node:stream";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findHelper, packageDir } from "./helper.js";
import { installHooks, shown as shownFile } from "./hooks.js";
import * as runtime from "./runtime.js";
import { transpile, TranspileError } from "./transpile.js";

const PROMPTS = { js: "> ", sh: "$ ", brush: "brush$ " };

// The rc file (PLAN 5.20): $XDG_CONFIG_HOME/shljs/rc.shljs if
// XDG_CONFIG_HOME is an absolute path, else ~/.config/shljs/rc.shljs, where
// ~ is os.homedir() (HOME on Unix, USERPROFILE on Windows).
// The standard rc file, run when there is no rc file (PLAN 5.30).
export const DEFAULT_RC = fileURLToPath(new URL("../lib/rc.shljs", import.meta.url));

export function rcPath() {
  const xdg = process.env.XDG_CONFIG_HOME;
  return join(xdg && isAbsolute(xdg) ? xdg : join(homedir(), ".config"), "shljs", "rc.shljs");
}

// The history (PLAN 5.56): $XDG_STATE_HOME/shljs/history if XDG_STATE_HOME
// is an absolute path, else ~/.local/state/shljs/history.
export function historyPath() {
  const xdg = process.env.XDG_STATE_HOME;
  return join(xdg && isAbsolute(xdg) ? xdg : join(homedir(), ".local", "state"), "shljs", "history");
}

// Makes the folder of the history, and moves ~/.shljs_history of an older
// ShlJS there when there is no history there yet (PLAN 5.56).
function prepareHistory(path) {
  mkdirSync(dirname(path), { recursive: true });
  const old = join(homedir(), ".shljs_history");
  if (existsSync(path) || !existsSync(old)) return;
  try {
    renameSync(old, path);
  } catch (error) {
    if (error.code !== "EXDEV") throw error;
    copyFileSync(old, path);
    unlinkSync(old);
  }
  process.stderr.write(`shljs: moved the history ${old} to ${path}\n`);
}

// The text of the rc file, or null when there is none (or with a message
// when it cannot be read).
function readRc(path) {
  try {
    return readFileSync(path, "utf8");
  } catch (e) {
    if (e.code !== "ENOENT") process.stderr.write(`shljs: ${path}: ${e.message}\n`);
    return null;
  }
}

// The place of the text in the line that a line of brush with >$ x becomes.
const BRUSH_TEXT = "__shljs_brush_text";

export function startRepl({ shell = false, rc = true, brush = null } = {}) {
  // With shljs --brush, the addon of brush (PLAN 5.54): the lines of the
  // mode "brush" go to brush, and `$` switches between it and JavaScript.
  const other = brush ? "brush" : "sh";
  let mode = brush ? "brush" : shell ? "sh" : "js";
  // The status with which ShlJS ends: that of exit in brush.
  let exitStatus = 0;
  // After exit in brush, no more lines run (from a pipe, they may come).
  let exiting = false;
  // The async functions that earlier inputs declared at the top level: their
  // calls in later inputs get await.
  const known = new Set();
  // The command functions (and names of `import command`) that earlier
  // inputs declared at the top level, as "command", and the namespaces of
  // `import command * as`, as "namespace": a later input calls them by
  // their names (PLAN 5.20).
  const knownCommands = new Map();
  // The names that earlier inputs declared at the top level, with their
  // kinds: a later `>$ name` does not declare them again (PLAN 5.20).
  const declared = new Map();
  const remember = (result) => {
    for (const [name, kind] of result.topKinds) declared.set(name, kind);
    for (const [name, isAsync] of result.top) {
      if (isAsync) known.add(name);
      else known.delete(name);
      const kind = result.topCommands.get(name);
      // Delete first, so that the namespaces stay in the order they were
      // declared in.
      knownCommands.delete(name);
      if (kind) knownCommands.set(name, kind);
    }
  };
  // The result of the input that runs, remembered when it has run, unless
  // it failed before anything ran: a SyntaxError (as a name declared
  // again) declares nothing, so the names are not forgotten (M4's review,
  // shima3/shljs#44).
  let pending = null;
  const settle = (error) => {
    if (pending && !(error instanceof repl.Recoverable) && error?.name !== "SyntaxError") remember(pending);
    pending = null;
  };
  // The repl reads the next line without waiting for an input that awaits.
  // From a terminal, the user waits; else (a pipe, a file) the lines are
  // given to the repl one by one, each when the one before has run.
  const terminal = Boolean(process.stdin.isTTY);
  // Job control: from a terminal, not on Windows, with the helper built.
  if (terminal && process.platform !== "win32") {
    // The helper (PLAN 5.7, 5.19). Without it, the notice says how to get
    // cargo, since npm install does not show what its script said.
    const helper = findHelper();
    if (helper) runtime.enableJobControl(helper);
    else process.stderr.write(`shljs: no job control (Ctrl-Z, jobs, fg, bg): build the helper with \`npm run build-helper\` in ${packageDir}, which needs Rust's cargo (https://rustup.rs)\n`);
  }
  // `import ... from "shljs"` and the import of .shljs files, from the rc
  // file and from inputs (`await import("./x.shljs")`).
  // The rc file, or without one the standard rc file of ShlJS (PLAN 5.30),
  // shown as rcShown in messages.
  let rcFile = rc ? rcPath() : null;
  let rcShown = rcFile === null ? null : shownFile(rcFile);
  if (rcFile !== null && !existsSync(rcFile)) {
    rcFile = DEFAULT_RC;
    rcShown = "(default rc)";
  }
  installHooks({ rcUrl: rcFile === null ? null : pathToFileURL(rcFile).href });
  const rcText = rcFile === null ? null : readRc(rcFile);
  // Running the rc file, which is shown as rcName in messages.
  let rcName = null;
  const input = terminal ? process.stdin : new PassThrough();
  let ready = () => {};
  let buffering = false;
  // No preview: in the shell mode it showed completed file names before Tab
  // (shima3/shljs#6), and the repl sets it once, for both modes.
  // The first prompt waits for the rc file.
  // Before the first prompt, so that the line of the move comes before it.
  const history = historyPath();
  if (process.stdin.isTTY) {
    try {
      prepareHistory(history);
    } catch (error) {
      process.stderr.write(`shljs: history: ${error.message}\n`);
    }
  }
  const server = repl.start({ prompt: rcText === null ? PROMPTS[mode] : "", ignoreUndefined: true, input, output: process.stdout, terminal, preview: false });
  // In the shell mode, Tab completes file names, not JavaScript (which made
  // `cat` into `catch`, shima3/shljs#6). In brush, names of commands too.
  const completeJs = server.completer;
  server.completer = (line, callback) => {
    if (mode === "brush") callback(null, completeBrush(brush, line));
    else if (mode !== "js" || /^\s*\$\s/.test(line)) callback(null, completeFile(line));
    else completeJs.call(server, line, callback);
  };
  server.context.__shljs = runtime;
  server.context.__shljs_file = "repl";
  server.context.env = process.env;
  // After a line of brush: exit there ends ShlJS, with its status.
  server.context.__shljs_brush_exit = (r) => {
    if (r === undefined) return;
    exitStatus = r.exit;
    exiting = true;
    server.close();
  };
  const evaluate = server.eval;
  const warn = (message) => process.stderr.write(`shljs: warning: ${message}\n`);

  // The settings of the interactive mode (PLAN 5.20, 2): the prompt, what is
  // shown before and after an input runs, and the mode, which is read only.
  const settings = { prompt: null, preexec: null, postexec: null };
  Object.defineProperty(settings, "mode", {
    enumerable: true,
    get: () => mode,
    set: () => { throw new TypeError("shljs.mode is read only: a line of $ alone switches the mode"); },
  });
  server.context.shljs = settings;
  // The text of a setting: a string, or what its function returns (a
  // function that is not async). null when it is not set, or when it fails,
  // which is told once for the same value.
  const warned = new Map();
  const textOf = (name, ...args) => {
    const value = settings[name];
    if (value === null || value === undefined) return null;
    let why = null;
    let text = value;
    if (typeof value === "function") {
      try {
        text = value(...args);
      } catch (e) {
        why = `threw ${e?.message ?? e}`;
      }
      if (why === null && typeof text?.then === "function") why = "returned a Promise; give a function that is not async";
      if (why === null && (text === null || text === undefined)) return null;
    } else if (typeof value !== "string") {
      why = `is ${typeof value}; give a string or a function`;
    }
    if (why === null) return String(text);
    if (warned.get(name) !== value) {
      warned.set(name, value);
      warn(`shljs.${name} ${why}`);
    }
    return null;
  };
  // The input that runs: its text and when it began, for postexec.
  let running = null;
  let failed = false;
  // Before each prompt (not of a continued input): postexec after an input
  // that ran, and the prompt from shljs.prompt.
  const displayPrompt = server.displayPrompt;
  server.displayPrompt = function (preserveCursor) {
    // (While the rc file runs, the prompt stays empty: it comes after.)
    if (!buffering && rcName === null) {
      if (running !== null) {
        const ran = running;
        running = null;
        const text = textOf("postexec", { input: ran.input, ms: Math.round(performance.now() - ran.start), failed });
        if (text !== null) process.stdout.write(text);
      }
      server.setPrompt(textOf("prompt") ?? PROMPTS[mode]);
    }
    return displayPrompt.call(this, preserveCursor);
  };

  // While an input runs, the terminal leaves raw mode and the repl stops
  // reading it: Ctrl-C then sends SIGINT to the commands (and to ShlJS, which
  // ignores it here; the runtime stops its command functions, PLAN 3.9), and
  // a command can read the terminal.
  const ignore = () => {};
  let entered = false;
  const enter = () => {
    if (!terminal || entered) return;
    entered = true;
    process.on("SIGINT", ignore);
    server.pause();
    // On Windows, the terminal is not read while the input runs: libuv would
    // read it in line mode, and when it stops that read (setRawMode(true) in
    // leave), the console can lose what brushroom wrote in the meantime
    // (S9 in shima3/shljs#253). server.resume() starts the read again.
    // _handle and readStop are internals of Node.js: look here when Node.js
    // is updated, as without them the read goes on, as before the fix.
    const h = process.stdin._handle;
    if (process.platform === "win32" && h?.reading) {
      h.reading = false;
      h.readStop();
    }
    process.stdin.setRawMode(false);
  };
  const leave = () => {
    if (!terminal || !entered) return;
    entered = false;
    process.stdin.setRawMode(true);
    server.resume();
    process.off("SIGINT", ignore);
  };

  server.eval = (text, context, file, answer) => {
    if (exiting) return;
    const done = (...args) => {
      settle(args[0]);
      leave();
      buffering = args[0] instanceof repl.Recoverable;
      if (args[0] && !buffering) failed = true;
      answer(...args);
      ready();
    };
    if (text.trim() === "$") {
      mode = mode === "js" ? other : "js";
      return done(null);
    }
    if (text.trim() === "") return done(null);
    // A line of brush goes to brush as it is, but for <$ x, >$ x and 2>$ x
    // at its end (PLAN 5.54), by the same path
    // as a command line (enter, for Ctrl-C and the terminal); a text that
    // stops at its end (`if` without `fi`, an open quote) is read on.
    if (mode === "brush") {
      // The repl of a terminal joins the lines of an input with \r.
      text = text.replace(/\r/g, "\n");
      if (brush.incomplete(text)) return done(new repl.Recoverable(new Error("brush: the text goes on")));
      const typed = text.replace(/\n$/, "");
      const { text: cmd, forms, wrong } = brush.splitForms(typed);
      if (wrong) {
        process.stderr.write("shljs: brush: <$, >$ and 2>$ can be written only at the end of the last command, each with a NAME: cmd ... <$ x >$ y 2>$ z [&] (a file named $ is '$')\n");
        return done(null);
      }
      let code = `__shljs_brush_exit(await __shljs.brushLine(${JSON.stringify(typed)}));`;
      if (forms !== "") {
        // The names are declared and assigned as by $ brushroom in a script:
        // the transpiler makes that line, with BRUSH_TEXT for the text.
        try {
          const result = transpile(`$ brushroom ${BRUSH_TEXT}${forms}`, { file: "repl", repl: true, known, knownCommands, declared, warn });
          const call = `__shljs.brushroomIO(__shljs_file, 1, "${BRUSH_TEXT}"`;
          code = `${result.code.replace(call, () => `__shljs.brushLineIO(${JSON.stringify(cmd)}`)}\n__shljs_brush_exit(__shljs.brushExit());`;
          pending = result;
        } catch (e) {
          if (!(e instanceof TranspileError)) return done(e);
          process.stderr.write(`shljs: ${e.message}\n`);
          return done(null);
        }
      }
      const before = textOf("preexec", typed);
      if (before !== null) process.stdout.write(before);
      running = { input: typed, start: performance.now() };
      failed = false;
      enter();
      return evaluate.call(server, code, context, file, (...args) => (exiting ? leave() : done(...args)));
    }
    let src = text;
    // In the shell mode, the first line is a command line (later lines are
    // its continuation after a `\`).
    if (mode === "sh" && !/^\s*\$\s/.test(src)) src = `$ ${src}`;
    let result;
    try {
      result = transpile(src, { file: "repl", repl: true, known, knownCommands, declared, warn, rcHint: { path: rcPath(), norc: !rc, exists: existsSync(rcPath()) } });
    } catch (e) {
      if (!(e instanceof TranspileError)) return done(e);
      if (e.incomplete) return done(new repl.Recoverable(e));
      process.stderr.write(`shljs: ${e.message}\n`);
      return done(null);
    }
    pending = result;
    // shljs.preexec, with the input as it was typed (PLAN 5.20).
    const typed = text.replace(/\n$/, "");
    const before = textOf("preexec", typed);
    if (before !== null) process.stdout.write(before);
    running = { input: typed, start: performance.now() };
    failed = false;
    enter();
    evaluate.call(server, result.code, context, file, done);
  };

  if (process.stdin.isTTY) {
    server.setupHistory(history, (error) => {
      if (error) process.stderr.write(`shljs: history: ${error.message}\n`);
    });
  }
  // An error thrown by an input does not reach the callback of eval: the
  // repl shows it with _handleError (Node.js 26), or with the listener of
  // "error" on its domain (Node.js 22 and 24). Neither is a documented API.
  // A command that failed is shown by its message, without a stack.
  const shown = (error) => {
    settle(error);
    leave();
    buffering = false;
    failed = true;
    let mine = true;
    if (error instanceof runtime.JobStopped) process.stderr.write(`\n${error.message}\n`);
    else if (error instanceof TranspileError) process.stderr.write(`shljs: ${error.message}\n`);
    else if (error instanceof runtime.ShellError && rcName !== null) process.stderr.write(`shljs: ${error.file}:${error.line}: ${error.message}\n`);
    else if (error instanceof runtime.ShellError) process.stderr.write(`shljs: ${error.message}\n`);
    else mine = false;
    if (mine) {
      server.clearBufferedCommand();
      server.displayPrompt();
    }
    return mine;
  };
  if (typeof server._handleError === "function") {
    const handleError = server._handleError;
    server._handleError = function (error) {
      if (!shown(error)) handleError.call(this, error);
      ready();
    };
  } else {
    const domain = server._domain;
    const listeners = domain.listeners("error");
    domain.removeAllListeners("error");
    domain.on("error", function (error) {
      if (!shown(error)) for (const f of listeners) f.call(this, error);
      ready();
    });
  }
  server.on("exit", () => process.exit(exitStatus));

  // Runs the rc file (PLAN 5.20) as one input, always as a .shljs file (also
  // with --sh), in the context of the inputs, so that what it declares is
  // there for them. A failure is shown with the file and the line, and the
  // interactive mode goes on.
  async function runRc() {
    rcName = rcShown;
    try {
      const result = transpile(rcText, { file: rcName, repl: true, known, knownCommands, declared, warn, rcDir: dirname(rcFile) });
      pending = result;
      server.context.__shljs_file = rcName;
      enter();
      // The repl answers by the callback, or (when the code throws) by
      // _handleError or its domain, which call ready.
      await new Promise((resolve) => {
        ready = () => { ready = () => {}; resolve(); };
        evaluate.call(server, result.code, server.context, rcFile, (error) => {
          settle(error);
          if (error) process.stderr.write(`shljs: ${rcName}: ${error.message}\n`);
          ready();
        });
      });
    } catch (e) {
      if (!(e instanceof TranspileError)) throw e;
      process.stderr.write(`shljs: ${e.message}\n`);
    } finally {
      leave();
      server.context.__shljs_file = "repl";
      rcName = null;
    }
    server.setPrompt(PROMPTS[mode]);
    server.displayPrompt();
  }

  const start = () => { if (!terminal) feed(input, () => buffering, (f) => { ready = f; }); };
  if (rcText === null) start();
  else runRc().then(start);
  return server;
}

// Gives the lines of the standard input to the repl one by one: each when
// the repl has answered the one before. A blank line outside a statement
// that goes on, and a line of a repl command (`.help`), get no answer.
async function feed(input, buffering, setReady) {
  const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const line of lines) {
    if (line.trim() === "" && !buffering()) continue;
    await new Promise((resolve) => {
      if (/^\s*\./.test(line) && !buffering()) setImmediate(resolve);
      else setReady(() => { setReady(() => {}); resolve(); });
      input.write(`${line}\n`);
    });
  }
  input.end();
}

// The names that complete the last word of a line of brush, as completeFile
// (PLAN 5.54, 12): of commands where one is written, else of files. An addon
// built before they were there has no commandWord and names.
export function completeBrush(brush, line) {
  // The repl of a terminal joins the lines of an input with \r.
  const word = brush.commandWord?.(line.replace(/\r/g, "\n"));
  if (word) {
    const own = runtime.brushBusy() ? [] : brush.names();
    // Only what comes after the word gets a `\`: `[` of /bin stays `[` (S5's
    // review of shima3/shljs#276). On Windows the case may differ.
    const typed = (n) => (n.startsWith(word) ? word + escapeName(n.slice(word.length)) : escapeName(n));
    const names = new Set([...own.filter((n) => n.startsWith(word)), ...pathCommands(word).map(typed)]);
    if (names.size > 0) return [[...names].sort(), word];
  }
  return completeFile(line, true);
}

// The commands in PATH whose names start with start. On Windows, those with
// an extension of PATHEXT, in lower case and without .exe, as one types them
// (HOSTNAME.EXE of System32 and hostname.exe of Git are one name; S9's review
// of shima3/shljs#275).
function pathCommands(start) {
  const windows = process.platform === "win32";
  const same = (s) => (windows ? s.toLowerCase() : s);
  const exts = windows ? (process.env.PATHEXT || ".COM;.EXE;.BAT;.CMD").toLowerCase().split(";") : null;
  const found = [];
  for (const dir of (process.env.PATH ?? "").split(delimiter)) {
    let names;
    try {
      names = readdirSync(dir || ".");
    } catch {
      continue;
    }
    for (const name of names) {
      if (!same(name).startsWith(same(start))) continue;
      if (exts && !exts.some((e) => e && same(name).endsWith(e))) continue;
      try {
        const path = join(dir || ".", name);
        accessSync(path, constants.X_OK);
        if (statSync(path).isFile()) found.push(windows ? same(name).replace(/\.exe$/, "") : name);
      } catch {
        // Not one that runs.
      }
    }
  }
  return found;
}

// The index of the close that ends what begins before i in s, or -1: a `}`
// of `${`, or a quote. It is for Tab only, and does not know comments.
function closeOf(s, i, close) {
  for (; i < s.length; i++) {
    const c = s[i];
    if (c === close) return i;
    if (c === "\\") { i++; continue; }
    if (close === "}" && /[{'"`]/.test(c)) i = closeOf(s, i + 1, c === "{" ? "}" : c);
    else if (close === "`" && c === "$" && s[i + 1] === "{") i = closeOf(s, i + 2, "}");
    if (i < 0) return -1;
  }
  return -1;
}

// The last word of a line, for Tab (PLAN 5.57): {word, text, quote, value,
// escape, js}. word is as it is typed and text without its quotes and `\`;
// quote is the quote that is open at the end ("" if none), escape whether a
// `\` ends the line, value whether a value whose text is not known is in it,
// js whether it is in a `${` or a template literal that is not closed.
function lastWord(line, inBrush) {
  // In brush, the `$(`, `(` and backquotes that are open, with the word that
  // each is in (none for a `(`).
  const open = [];
  let at, text, quote, value;
  const begin = (i) => { at = i; text = ""; quote = ""; value = false; };
  begin(0);
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    const next = line[i + 1];
    if (quote === "'") {
      if (c === "'") quote = "";
      else text += c;
    } else if (c === "\\") {
      if (next === undefined) return { word: line.slice(at), text, quote, value, escape: true };
      if (quote && !'"\\$`\r\n'.includes(next)) { text += c; continue; }
      i++;
      if (next !== "\n" && next !== "\r") text += next;
      else if (!quote && !inBrush) begin(i + 1);
    } else if (c === quote) quote = "";
    else if (inBrush && !quote && open.at(-1)?.close === c) {
      const { outer } = open.pop();
      if (outer) {
        ({ at, text, quote } = outer);
        value = true;
      } else begin(i + 1);
    } else if (inBrush && ((c === "$" && next === "(") || c === "`")) {
      open.push({ close: c === "$" ? ")" : c, outer: { at, text, quote } });
      if (c === "$") i++;
      begin(i + 1);
    } else if (inBrush ? c === "$" : !quote && ((c === "$" && next === "{") || c === "`")) {
      value = true;
      if (c === "$" && next !== "{") continue;
      const end = closeOf(line, i + (c === "$" ? 2 : 1), c === "$" ? "}" : c);
      if (end < 0) {
        const word = /[^\s'"]*$/.exec(line)[0];
        return { word, text: word, quote: "", value: false, escape: false, js: true };
      }
      i = end;
    } else if (quote) text += c;
    else if (c === "'" || c === '"') quote = c;
    else if (/[ \t\r\n;|&<>()]/.test(c)) {
      if (inBrush && c === "(") open.push({ close: ")", outer: null });
      begin(i + 1);
    } else text += c;
  }
  return { word: line.slice(at), text, quote, value, escape: false };
}

// The text of a name as it is written on the line, in the quote that is open
// ("" if none), so that it stays one word. first: it begins the word.
function escapeName(name, quote = "", first = false) {
  if (quote === "'") return name.replaceAll("'", "'\\''");
  if (quote === '"') return name.replace(/["\\$`]/g, "\\$&");
  const s = name.replace(/[ \t"'\\$`&|;<>()*?[\]{}!]/g, "\\$&");
  return first ? s.replace(/^[~#]/, "\\$&") : s;
}

// The file names that complete the last word of line: [names, word]. A name
// is the word as it is typed with the rest after it, quoted as the word is
// (PLAN 5.57).
export function completeFile(line, inBrush = false) {
  const { word, text, quote, value, escape, js } = lastWord(line, inBrush);
  if (value) return [[], word];
  // A `~` alone becomes `~/`, as in bash (M1's review, #229).
  if (word === "~") return [["~/"], word];
  const slash = text.lastIndexOf("/");
  const dir = text.slice(0, slash + 1);
  const start = text.slice(slash + 1);
  // `~/` at the start is the home, as on the command line (PLAN 5.43); the
  // names keep the `~`, as in bash. In quotes it is not.
  const read = word.startsWith("~/") ? runtime.home() + dir.slice(1) : dir === "" ? "." : dir;
  let entries;
  try {
    entries = readdirSync(read, { withFileTypes: true });
  } catch {
    return [[], word];
  }
  const names = [];
  for (const e of entries) {
    if (!e.name.startsWith(start) || (e.name.startsWith(".") && !start.startsWith("."))) continue;
    // A command line of ShlJS cannot write a newline in a word.
    if (/[\r\n]/.test(e.name)) continue;
    const rest = e.name.slice(start.length) + (e.isDirectory() ? "/" : "");
    if (js) names.push(word + rest);
    else if (!escape) names.push(word + escapeName(rest, quote, word === ""));
    // The `\` that is typed takes the next character; in "...", only these.
    else if (rest !== "" && (!quote || '"\\$`'.includes(rest[0]))) names.push(word + rest[0] + escapeName(rest.slice(1), quote));
  }
  return [names.sort(), word];
}
