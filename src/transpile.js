// The transpiler of shljs: it finds the command lines in a source and turns
// each into a call of the runtime, keeping every other character as it is.
// The plan is in docs/PLAN-ja.md (3.1, 3.6 and 4.2). Stage 2: a command line
// is one external command with arguments and redirections; pipes and
// operators are errors until their stages.

import { isBuiltin as isBuiltinModule } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { escape as escapePattern, isPattern } from "./pattern.js";
import { analyze } from "./scope.js";
import { copyPoints, mark, sourceMapComment, unmark } from "./sourcemap.js";

export class TranspileError extends Error {
  // incomplete: the source ends before the statement does, so that the
  // interactive mode reads more lines (PLAN 5.6).
  constructor(message, line, incomplete = false) {
    super(message);
    this.name = "TranspileError";
    this.line = line;
    this.incomplete = incomplete;
  }
}

const INCOMPLETE = /^unterminated (comment|\$\{|template literal)$|^'\\' at the end of the source$/;

// Keywords after which an expression cannot end: a newline after them does
// not end the statement.
const CONTINUING_KEYWORDS = new Set([
  "typeof", "void", "delete", "new", "in", "of", "instanceof", "await",
  "yield", "extends", "let", "const", "var", "case", "export", "import",
  "throw",
]);
// Keywords after which `/` begins a regular expression.
const KEYWORDS = new Set([
  ...CONTINUING_KEYWORDS, "return", "else", "do", "if", "while", "for",
  "with", "switch", "catch", "try", "finally", "function", "class", "default",
]);
const CONTROL_HEADS = new Set(["if", "while", "for", "with"]);
const BODY_KEYWORDS = new Set(["else", "do"]);
const BLOCK_KEYWORDS = new Set(["else", "do", "try", "catch", "finally"]);

const isIdStart = (c) => /[A-Za-z_$\u0080-￿]/.test(c);
const isIdChar = (c) => /[A-Za-z0-9_$\u0080-￿]/.test(c);
const isBlank = (c) => c === " " || c === "\t";

// The `)` that closes the `(` at i in src, or -1: it skips strings,
// template literals, comments and nested brackets (PLAN 5.32). It does not
// know regular expressions, which need the token before them to be told
// from a division: a `)` in one (`$(a = /\)/, i) =>`) ends the list too
// soon, and the arrow stays a call (S9's review of #89).
function closeParen(src, i) {
  const open = [];
  for (let j = i; j < src.length; j++) {
    const c = src[j];
    if (c === "'" || c === '"') {
      for (j++; j < src.length && src[j] !== c && src[j] !== "\n"; j++) if (src[j] === "\\") j++;
    } else if (c === "`") {
      for (j++; j < src.length && src[j] !== "`"; j++) {
        if (src[j] === "\\") j++;
        else if (src[j] === "$" && src[j + 1] === "{") { j = closeParen(src, j + 1); if (j < 0) return -1; }
      }
    } else if (c === "/" && src[j + 1] === "/") {
      while (j < src.length && src[j] !== "\n") j++;
    } else if (c === "/" && src[j + 1] === "*") {
      j = src.indexOf("*/", j + 2);
      if (j < 0) return -1;
      j++;
    } else if (c === "(" || c === "[" || c === "{") open.push(c);
    else if (c === ")" || c === "]" || c === "}") {
      const o = open.pop();
      if (o !== { ")": "(", "]": "[", "}": "{" }[c]) return -1;
      if (open.length === 0) return j;
    }
  }
  return -1;
}

// At the `$` at pos: `$ (...) =>` or `$(...) =>`, with the `)` and the `=>`
// on one line? Then {close, after, blank}: the position of the `)`, the
// text from its end to the body, and whether a blank follows the `$`
// (PLAN 5.32). Else null.
function arrowAt(src, pos) {
  const m = /^\$([ \t]*)\(/.exec(src.slice(pos, pos + 40));
  if (!m) return null;
  const close = closeParen(src, pos + m[0].length - 1);
  if (close < 0) return null;
  const after = /^[ \t]*=>\s*/.exec(src.slice(close + 1, close + 200));
  return after ? { close, after: after[0], blank: m[1] !== "" } : null;
}

class Scanner {
  constructor(src, file) {
    this.src = src;
    this.file = file;
    this.i = 0;
    // The last significant token: {type, value, kind}. type is "start",
    // "punct", "word", "value" (number, string, template, regular expression).
    this.last = { type: "start" };
    this.prev = { type: "start" };
    // Open brackets: {ch, kind}. kind of "{" is "block", "object", "class"
    // or "template"; kind of "(" is "control" or "paren".
    this.stack = [];
    this.classPending = false;
    // Warnings of the scanner, as [line, message].
    this.warnings = [];
    this.casePending = -1; // depth of a `case`/`default` waiting for its `:`
    this.doPending = []; // by depth, the `do`s whose `while` has not come
    this.edits = [];
    this.inCommand = 0; // depth of the `${...}` of command lines
  }

  lineAt(pos) {
    let n = 1;
    for (let k = 0; k < pos; k++) if (this.src[k] === "\n") n++;
    return n;
  }

  error(message, pos) {
    const line = this.lineAt(pos);
    return new TranspileError(`${this.file}:${line}: ${message}`, line);
  }

  setLast(tok) {
    this.prev = this.last;
    this.last = tok;
  }

  // Whether the last token can end an expression.
  lastEndsExpression() {
    const t = this.last;
    if (t.type === "value") return true;
    if (t.type === "word") return !KEYWORDS.has(t.value) || t.value === "this";
    if (t.type === "punct") {
      if (t.value === ")") return t.kind !== "control";
      if (t.value === "]") return true;
      if (t.value === "}") return t.kind === "object" || t.kind === "class";
      if (t.value === "++" || t.value === "--") return true;
    }
    return false;
  }

  // Where a line that begins with `$ ` stands: "command", "body" (the body
  // of a control statement without braces) or "js".
  lineKind() {
    const top = this.stack[this.stack.length - 1];
    if (top && top.kind !== "block") return "js";
    const t = this.last;
    if (t.type === "start") return "command";
    if (t.type === "punct") {
      if (t.value === ";" || t.value === "{" || t.value === "}" || t.value === "case:") return "command";
      if (t.value === ")" && t.kind === "control") return "body";
    }
    if (t.type === "word" && BODY_KEYWORDS.has(t.value)) return "body";
    if (t.type === "word" && t.value === "return") return "command";
    // A newline after a token that ends an expression ends the statement,
    // since `x $ ...` cannot continue it.
    return this.lastEndsExpression() ? "command" : "js";
  }

  // Whether the text after a `$ ` in the middle of a line reads as a command
  // (a word, a quote, an option or a `${`) rather than as JavaScript
  // (`$ = 1`, `$ (x)`, `$ in o`).
  looksLikeCommand(pos) {
    let j = pos;
    while (j < this.src.length && isBlank(this.src[j])) j++;
    const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(this.src.slice(j, j + 20));
    if (m) return !["in", "of", "instanceof"].includes(m[0]);
    return /^['"\-]/.test(this.src[j] ?? "") || this.src.startsWith("${", j);
  }

  // At `import` (from pos to this.i): an `import command { ... } from ...`
  // (or `import command name from`, or `import command * as ns from`)?
  // Then records it to become `import`, and its names to be called by name,
  // and returns true (PLAN 5.20).
  // `import command from "m"` and `import command, {...}` import a binding
  // named command. Blanks between the words may be newlines, as in
  // JavaScript.
  importCommand(pos) {
    if (this.last.type === "punct" && this.last.value === ".") return false;
    const m = /^\s+command\s*(?=[{*]|[A-Za-z_$])/.exec(this.src.slice(this.i, this.i + 200));
    if (!m) return false;
    const rest = this.src.slice(this.i + m[0].length, this.i + m[0].length + 100);
    if (/^from\b/.test(rest) && !/^from\s+from\b/.test(rest)) return false;
    if (m[0] === m[0].trimEnd() && /^[A-Za-z_$]/.test(rest)) return false;
    const end = this.i + m[0].length;
    this.edits.push({ start: pos, end, imp: true, line: this.lineAt(pos) });
    this.i = end;
    this.setLast({ type: "word", value: "import" });
    return true;
  }

  // At `function$` (from pos to this.i): a `function$ name(...)`? Then
  // records it to become `async function` and returns true (PLAN 3.3,
  // 5.20). The name is on the same line; else function$ is a name, as in
  // JavaScript (`function$ = 1`, `function$ in o`). It is a declaration or
  // an expression (PLAN 5.23), as acorn reads it later (src/scope.js); here
  // go the errors of where it cannot stand.
  commandFunction(pos) {
    const rest = this.src.slice(this.i, this.i + 200);
    const m = /^[ \t]+([A-Za-z_$][A-Za-z0-9_$]*)/.exec(rest);
    if (!m && this.last.type === "word" && (this.last.value === "export" || this.last.value === "default")) {
      throw this.error("an exported function$ needs a name: export function$ name(args, input, output) { ... }", pos);
    }
    if (!m || ["in", "of", "instanceof", "as", "from"].includes(m[1])) {
      if (/^[ \t]*(?:\/\/[^\n]*)?\r?\n\s*[A-Za-z_$][A-Za-z0-9_$]*\s*\(/.test(rest) && this.lineKind() === "command") {
        throw this.error("write the name of a function$ on its line: function$ name(args, input, output) { ... }", pos);
      }
      return false;
    }
    if (this.last.type === "word" && this.last.value === "async") {
      throw this.error("a function$ is async already; write it without async: function$ name(args, input, output) { ... }", pos);
    }
    // `export function$ name` and `export default function$ name`, at the
    // top level (PLAN 5.31).
    const exported = this.last.type === "word" && (this.last.value === "export" || this.last.value === "default") &&
      /(?:^|[;{}\n])[ \t]*export[ \t]+(?:default[ \t]+)?$/.test(this.src.slice(Math.max(0, pos - 200), pos));
    if (exported && this.stack.length > 0) throw this.error("export function$ can stand only at the top level", pos);
    if (this.inCommand > 0) {
      throw this.error("a function$ cannot stand in a command line; put it in a variable first: const up = function$ up(args, input, output) { ... }; $ ls | ${up}", pos);
    }
    const kind = exported ? "command" : this.lineKind();
    if (kind === "body") {
      throw this.error("a function$ after if (...), else, while (...), do or for (...) needs a block: { function$ name(args, input, output) { ... } }", pos);
    }
    // Where a property or a method begins: after `{`, `,` or `;` (or `}`,
    // or a word that begins a method) in an object or a class body; not
    // after an operator word (`{ k: typeof function$ f() {} }`, S9's review).
    const top = this.stack[this.stack.length - 1];
    const t = this.last;
    if (top && (top.kind === "object" || top.kind === "class") &&
      ((t.type === "word" && ["static", "async", "get", "set", "accessor"].includes(t.value)) ||
        (t.type === "punct" && ["{", ",", ";", "}"].includes(t.value)))) {
      throw this.error(top.kind === "class"
        ? `a function$ cannot be a method of a class; write it as a field: ${m[1]} = function$ ${m[1]}(args, input, output) { ... };`
        : `a function$ cannot be a method of an object; write it as a value: { ${m[1]}: function$ ${m[1]}(args, input, output) { ... } }`, pos);
    }
    const end = this.i + m[0].length - m[1].length;
    this.edits.push({ start: pos, end, fn: m[1], line: this.lineAt(pos) });
    this.i = end;
    this.setLast({ type: "word", value: "function" });
    return true;
  }

  // At a `$` (from pos to this.i), not a property: a
  // `$ (args, input, output) => { ... }`? Then records it to become
  // `async (...) => { ... }` and returns true (PLAN 5.32). Else `$(...)` and
  // `$ (...)` call a function named $ (jQuery and the like). `$(...) =>`
  // without a blank is an error that suggests the blank.
  commandArrow(pos) {
    const arrow = arrowAt(this.src, pos);
    if (!arrow) return false;
    const { close, after } = arrow;
    const form = "$ (args, input, output) => { ... }";
    if (!arrow.blank) throw this.error(`write $ ( with a blank: ${form}`, pos);
    if (this.inCommand > 0) {
      throw this.error(`a ${form} cannot stand in a command line; put it in a variable first: const up = ${form}; $ ls | \${up}`, pos);
    }
    if (this.last.type === "word" && this.last.value === "async") {
      throw this.error(`a $ (...) => is async already; write it without async: ${form}`, pos);
    }
    if (this.src[close + 1 + after.length] !== "{") {
      throw this.error(`the body of a $ (...) => is a block: ${form}`, pos);
    }
    this.edits.push({ start: pos, end: pos + 1, fn: "=>", arrow: true, line: this.lineAt(pos) });
    this.setLast({ type: "word", value: "async" });
    return true;
  }

  // At `function` or `command` (from pos to this.i): the forms that look
  // like `function$ name(...)` but are not (PLAN 5.20): `command function
  // name` (before 2026-12-05) and `function $ name` are errors, and
  // `function $(` defines a plain function named $, with a warning.
  notCommandFunction(word, pos) {
    const rest = this.src.slice(this.i, this.i + 200);
    if (word === "command" && /^[ \t]+function[ \t]+[A-Za-z_$]/.test(rest)) {
      throw this.error("command function is now written function$: function$ name(args, input, output) { ... }", pos);
    }
    if (word !== "function") return;
    if (/^[ \t]+\$[ \t]+[A-Za-z_$]/.test(rest)) {
      throw this.error("write function$ without a blank: function$ name(args, input, output) { ... }", pos);
    }
    if (/^[ \t]+\$[ \t]*\(/.test(rest)) {
      this.warnings.push([this.lineAt(pos), "function $(...) defines a plain function named $; a command function is written function$ name(args, input, output) { ... }"]);
    }
  }

  // At a line start (pos is just after a newline, or 0): a command line?
  atLineStart(pos) {
    let j = pos;
    while (j < this.src.length && isBlank(this.src[j])) j++;
    if (this.src[j] !== "$" || !isBlank(this.src[j + 1] ?? "")) return false;
    // `$ (args, input, output) => {`: a command arrow function, not a
    // command line, which cannot begin with `(` (PLAN 5.32).
    if (arrowAt(this.src, j)) return false;
    const kind = this.lineKind();
    if (kind === "js") return false;
    this.commandLine(j, kind === "body");
    return true;
  }

  // Reads the command line whose `$` is at pos. body: it is the body of a
  // control statement without braces (PLAN 5.13).
  commandLine(pos, body) {
    if (this.bashroomPipe(pos, body)) return;
    const cmd = parseCommandLine(this, pos, true);
    // `$ NAME=value ... bashroom cmd ...` (PLAN 5.52).
    if (cmd.room) {
      this.bashroomPipe(pos, body, cmd.room);
      return;
    }
    this.edits.push({ start: pos, end: cmd.end, cmd, line: this.lineAt(pos), body });
    this.i = cmd.end;
    this.setLast({ type: "punct", value: ";" });
  }

  // `$ bashroom cmd ... |$ f` (PLAN 5.45), whose `$` is at pos: the bash
  // command as it is written, to the first `|$ ` outside the quotes of bash,
  // and then the JavaScript expression f. Two edits: the head, which
  // becomes `await __shljs.bashroomPipe(file, line, "cmd ...", `, and
  // the end of f (zero wide), which closes it. Returns false for another
  // command line.
  //
  // Or `$ bashroom cmd ... <$ x >$ y 2>$ z` (PLAN 5.46): the first `<$ `,
  // `>$ ` or `2>$ ` outside the quotes ends the command, and only these
  // with names follow. One edit, of the whole line, with io: [{fd, name}].
  //
  // pre: the `NAME=value` words of ShlJS before `bashroom` (PLAN 5.52), as
  // parseCommandLine read them, {assigns, at}, at where `bashroom` begins.
  bashroomPipe(pos, body, pre = null) {
    const src = this.src;
    const form = "$ bashroom cmd ..., $ bashroom cmd ... |$ (input, output) => { ... }, or $ bashroom cmd ... <$ x >$ y 2>$ z [&]";
    let start;
    if (pre) {
      const m = /^bashroom[ \t]+(?=[^ \t\r\n])/.exec(src.slice(pre.at, pre.at + 30));
      if (!m) throw this.error("NAME=value before bashroom needs a command of bash after it (NAME=value bashroom cmd ... |$ f, or >$ x); bashroom alone takes none", pos);
      start = pre.at + m[0].length;
    } else {
      const m = /^\$[ \t]+(bashroom|brushroom)[ \t]+(?=[^ \t\r\n])/.exec(src.slice(pos, pos + 30));
      if (!m) return false;
      start = pos + m[0].length;
      // `$ brushroom cmd ...` (PLAN 5.54): brush, in the addon. Its first
      // stage has the form without |$ and the redirections only.
      if (m[1] === "brushroom") return this.brushroom(pos, body, start);
    }
    const env = pre ? pre.assigns : null;
    let end = src.indexOf("\n", start);
    if (end < 0) end = src.length;
    const quote = (at) => this.error(`an unterminated quote of bash in ${form}; the command of bash is on one line`, at);
    let sep = -1;
    let io = false;
    // Where a comment of bash begins (a # at the start of a word, after a
    // blank or ;&|()<>, outside quotes), or end: what follows is not looked at (M1's review of #243).
    let hash = end;
    for (let i = start; i < end;) {
      const c = src[i];
      if (c === "\\") { i += 2; continue; }
      if (c === "#" && (i === start || /[ \t;&|()<>]/.test(src[i - 1]))) {
        hash = i;
        break;
      }
      if (c === "'") {
        const e = src.indexOf("'", i + 1);
        if (e < 0 || e >= end) throw quote(i);
        i = e + 1;
        continue;
      }
      if (c === '"' || (c === "$" && src[i + 1] === "'")) {
        const q = c === '"' ? '"' : "'";
        let j = c === '"' ? i + 1 : i + 2;
        while (j < end && src[j] !== q) j += src[j] === "\\" ? 2 : 1;
        if (j >= end) throw quote(i);
        i = j + 1;
        continue;
      }
      if (c === "|" && src[i + 1] === "$" && isBlank(src[i + 2] ?? "") && src[i - 1] !== "|") {
        sep = i;
        break;
      }
      // `<$ `, `>$ ` and `2>$ ` (the 2 after a blank), not `<<$ ` or `>>$ `.
      if ((c === "<" || c === ">") && src[i + 1] === "$" && isBlank(src[i + 2] ?? "") && src[i - 1] !== c) {
        sep = c === ">" && src[i - 1] === "2" && isBlank(src[i - 2] ?? "") ? i - 1 : i;
        io = true;
        break;
      }
      i++;
    }
    // `$ bashroom cmd ...` alone (PLAN 5.53): the whole line is bash, with
    // the standard input, output and error of ShlJS; the line waits.
    const plain = sep < 0;
    if (plain) {
      sep = end;
      io = true;
      const cmd = src.slice(start, hash);
      if (/&[ \t\r]*$/.test(cmd) && !/&&[ \t\r]*$/.test(cmd)) {
        throw this.error(`a & at the end of $ bashroom cmd ... is not made, as the line could not wait for the command: write >$ x & (or <$ x &, 2>$ x &) to run it while the script goes on`, pos);
      }
    }
    const text = src.slice(start, sep).trim();
    if (text === "") throw this.error(`$ bashroom needs a command of bash before ${io ? "<$, >$ or 2>$" : "|$"}: ${form}`, pos);
    if (this.browser) throw this.error("bashroom is not made in the browser runtime, as the page has no terminal", pos);
    const line = this.lineAt(pos);
    if (plain) {
      this.edits.push({ start: pos, end, room: text, io: [], bg: false, env, line, body, at: end });
      this.i = end;
      this.setLast({ type: "punct", value: ";" });
      return true;
    }
    if (io) {
      const rest = /^((?:[ \t]*(?:<|2?>)\$[ \t]+[A-Za-z_$][\w$]*)+(?:[ \t]*&)?)[ \t]*(?:\/\/.*)?\r?$/.exec(src.slice(sep, end));
      if (!rest) throw this.error(`after <$, >$ or 2>$ of bashroom, only <$ NAME, >$ NAME, 2>$ NAME and a & at the end can be written: ${form}`, sep);
      const ios = [];
      for (const r of rest[1].matchAll(/(<|2>|>)\$[ \t]+([A-Za-z_$][\w$]*)/g)) {
        const fd = { "<": 0, ">": 1, "2>": 2 }[r[1]];
        if (ios.some((x) => x.fd === fd)) throw this.error(`bashroom takes ${r[1]}$ once`, sep);
        ios.push({ fd, name: r[2] });
      }
      const bg = rest[1].trimEnd().endsWith("&");
      this.edits.push({ start: pos, end: sep + rest[1].length, room: text, io: ios, bg, env, line, body, at: sep });
      this.i = sep + rest[1].length;
      this.setLast({ type: "punct", value: ";" });
      return true;
    }
    this.edits.push({ start: pos, end: sep + 3, room: text, env, line });
    // A function written there is made async, and its `for ... of` read
    // with await, as a command function (M1's review of #232): an edit of
    // its first character, or of the `async` written.
    let f = sep + 3;
    while (isBlank(src[f] ?? "")) f++;
    const head = src.slice(f, f + 200);
    let fnText = null;
    let fnEnd = f + 1;
    if (/^async\b/.test(head)) { fnText = "async"; fnEnd = f + 5; }
    else if (/^function\b/.test(head) || /^[A-Za-z_$][\w$]*[ \t]*=>/.test(head)) fnText = `async ${src[f]}`;
    else if (src[f] === "(") {
      const close = closeParen(src, f);
      if (close >= 0 && /^[ \t]*=>/.test(src.slice(close + 1, close + 20))) fnText = "async (";
    }
    if (fnText !== null) this.edits.push({ start: f, end: fnEnd, fn: "=>", arrow: true, fnText, line });
    // The expression f, as JavaScript, with its command lines.
    this.i = sep + 3;
    this.last = { type: "start" };
    this.prev = { type: "start" };
    this.scan(false, true);
    if (src.slice(sep + 3, this.i).trim() === "") throw this.error(`|$ needs a function after it: ${form}`, sep);
    // At a newline, `)` goes before the next line (after a // comment of
    // this line); else at the `;` or the bracket that ends f.
    const atNewline = src[this.i] === "\n";
    const close = atNewline ? this.i + 1 : this.i;
    this.edits.push({ start: close, end: close, roomEnd: atNewline ? ");" : ")", line });
    this.setLast({ type: "punct", value: ";" });
    return true;
  }

  // `$ brushroom cmd ...` (PLAN 5.54), whose `$` is at pos and whose bash
  // text begins at start: the whole line is bash, as `$ bashroom cmd ...`
  // (5.53), run by the shell of brush; the line waits for it. `|$`, `<$`,
  // `>$`, `2>$` and `NAME=value` before it are not made yet (stage 3).
  brushroom(pos, body, start) {
    const src = this.src;
    let end = src.indexOf("\n", start);
    if (end < 0) end = src.length;
    const quote = (at) => this.error("an unterminated quote of bash in $ brushroom cmd ...; the command of bash is on one line", at);
    let hash = end;
    for (let i = start; i < end;) {
      const c = src[i];
      if (c === "\\") { i += 2; continue; }
      if (c === "#" && (i === start || /[ \t;&|()<>]/.test(src[i - 1]))) {
        hash = i;
        break;
      }
      if (c === "'") {
        const e = src.indexOf("'", i + 1);
        if (e < 0 || e >= end) throw quote(i);
        i = e + 1;
        continue;
      }
      if (c === '"' || (c === "$" && src[i + 1] === "'")) {
        const q = c === '"' ? '"' : "'";
        let j = c === '"' ? i + 1 : i + 2;
        while (j < end && src[j] !== q) j += src[j] === "\\" ? 2 : 1;
        if (j >= end) throw quote(i);
        i = j + 1;
        continue;
      }
      if (((c === "|" && src[i - 1] !== "|") || ((c === "<" || c === ">") && src[i - 1] !== c)) && src[i + 1] === "$" && isBlank(src[i + 2] ?? "")) {
        throw this.error(`${c === "|" ? "|$" : `${c}$`} of brushroom is not made yet (PLAN 5.54): write $ brushroom cmd ... alone, or use bashroom`, i);
      }
      i++;
    }
    const cmd = src.slice(start, hash);
    if (/&[ \t\r]*$/.test(cmd) && !/&&[ \t\r]*$/.test(cmd)) {
      throw this.error("a & at the end of $ brushroom cmd ... is not made, as the line could not wait for the command", pos);
    }
    const text = src.slice(start, end).trim();
    if (this.browser) throw this.error("brushroom is not made in the browser runtime, which cannot load the addon of brush", pos);
    this.edits.push({ start: pos, end, room: text, io: [], bg: false, env: null, brush: true, line: this.lineAt(pos), body, at: end });
    this.i = end;
    this.setLast({ type: "punct", value: ";" });
    return true;
  }

  run() {
    const src = this.src;
    if (src.startsWith("#!")) {
      const nl = src.indexOf("\n");
      this.i = nl < 0 ? src.length : nl;
    } else {
      this.atLineStart(0);
    }
    this.scan(false);
    return this.edits;
  }

  // Scans JavaScript. With inExpr, it returns at the `}` that closes the
  // `${` it was called for (this.i at that `}`), and finds no command lines.
  // With tail, it scans the function of `$ bashroom cmd |$ f` (PLAN 5.45):
  // it returns where f ends, at a `;`, `,` or closing bracket of its depth,
  // or at a newline after something that ends an expression (or a `}`).
  scan(inExpr, tail = false) {
    const src = this.src;
    const depth = this.stack.length;
    while (this.i < src.length) {
      const c = src[this.i];
      if (tail && this.stack.length === depth) {
        if (c === ";" || c === "," || c === ")" || c === "]" || c === "}") return;
        if (c === "\n" && (this.lastEndsExpression() || (this.last.type === "punct" && this.last.value === "}"))) return;
      }
      if (c === "\n") {
        this.i++;
        if (!inExpr) this.atLineStart(this.i);
        continue;
      }
      if (isBlank(c) || c === "\r") { this.i++; continue; }
      if (c === "/" && src[this.i + 1] === "/") {
        while (this.i < src.length && src[this.i] !== "\n") this.i++;
        continue;
      }
      if (c === "/" && src[this.i + 1] === "*") {
        const e = src.indexOf("*/", this.i + 2);
        if (e < 0) throw this.error("unterminated comment", this.i);
        this.i = e + 2;
        continue;
      }
      if (c === "'" || c === '"') { this.skipString(c); this.setLast({ type: "value" }); continue; }
      if (c === "`") { this.skipTemplate(); this.setLast({ type: "value" }); continue; }
      if (c === "/") {
        if (this.lastEndsExpression()) { this.i++; this.setLast({ type: "punct", value: "/" }); }
        else { this.skipRegex(); this.setLast({ type: "value" }); }
        continue;
      }
      if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[this.i + 1] ?? ""))) {
        while (this.i < src.length && /[0-9A-Za-z_.]/.test(src[this.i])) this.i++;
        this.setLast({ type: "value" });
        continue;
      }
      if (isIdStart(c) || c === "\\") {
        const s = this.i;
        while (this.i < src.length && (isIdChar(src[this.i]) || src[this.i] === "\\")) this.i++;
        const word = src.slice(s, this.i);
        // A property name (`t.do`, `o?.class`) is no keyword: it ends an
        // expression as a value does.
        if (this.last.type === "punct" && (this.last.value === "." || this.last.value === "?.")) {
          this.setLast({ type: "value" });
          continue;
        }
        // `$ ` in the middle of the line, where a statement begins: the body
        // of a control statement (PLAN 5.13), or an error where it looks
        // like a command. Else it is JavaScript (`if (c) $ (x);`).
        if (word === "$" && isBlank(src[this.i] ?? "")) {
          const kind = this.lineKind();
          if ((kind === "body" || kind === "command") && this.looksLikeCommand(this.i)) {
            if (kind === "body") { this.commandLine(s, true); continue; }
            throw this.error("a command line begins its own line, or follows if (...), else, while (...), do or for (...)", s);
          }
        }
        // Each `do` waits for its `while`, which has no body.
        if (word === "do") this.doPending[this.stack.length] = (this.doPending[this.stack.length] ?? 0) + 1;
        if (word === "function$" && this.commandFunction(s)) continue;
        if (word === "$" && this.commandArrow(s)) continue;
        this.notCommandFunction(word, s);
        if (word === "import" && this.importCommand(s)) continue;
        if (word === "class") this.classPending = true;
        if (word === "case" || word === "default") this.casePending = this.stack.length;
        this.setLast({ type: "word", value: word });
        continue;
      }
      if (c === "{") {
        this.stack.push({ ch: "{", kind: this.braceKind() });
        this.i++;
        this.setLast({ type: "punct", value: "{" });
        continue;
      }
      if (c === "(") {
        // The `while` of `do ... while (c)` comes after the `}` or `;` that
        // ends the body of its `do`, at the same depth.
        const depth = this.stack.length;
        const doWhile = this.last.type === "word" && this.last.value === "while" &&
          this.prev.type === "punct" && (this.prev.value === "}" || this.prev.value === ";") &&
          (this.doPending[depth] ?? 0) > 0;
        if (doWhile) this.doPending[depth]--;
        const control = !doWhile && this.last.type === "word" && (CONTROL_HEADS.has(this.last.value) ||
          (this.last.value === "await" && this.prev.type === "word" && this.prev.value === "for"));
        this.stack.push({ ch: "(", kind: control ? "control" : "paren" });
        this.i++;
        this.setLast({ type: "punct", value: "(" });
        continue;
      }
      if (c === "[") {
        this.stack.push({ ch: "[", kind: "bracket" });
        this.i++;
        this.setLast({ type: "punct", value: "[" });
        continue;
      }
      if (c === "}" || c === ")" || c === "]") {
        if (c === "}" && inExpr && this.stack.length === depth) return;
        const open = this.stack.pop();
        const want = { "}": "{", ")": "(", "]": "[" }[c];
        if (!open || open.ch !== want) throw this.error(`unexpected '${c}'`, this.i);
        if (open.kind === "template") throw this.error("internal error: template", this.i);
        this.i++;
        this.setLast({ type: "punct", value: c, kind: open.kind });
        continue;
      }
      if (c === ":" && this.casePending === this.stack.length) {
        this.casePending = -1;
        this.i++;
        this.setLast({ type: "punct", value: "case:" });
        continue;
      }
      // Other punctuators: take the longest of the common ones.
      const m = /^(=>|\+\+|--|\?\?=?|\?\.|\.\.\.|[=!]==?|[<>]=?|&&=?|\|\|=?|[-+*%&|^]=?|\*\*=?|<<=?|>>>?=?|[;,?:.~!])/.exec(src.slice(this.i, this.i + 4));
      const p = m ? m[0] : c;
      if (p === ";") this.casePending = -1;
      this.i += p.length;
      this.setLast({ type: "punct", value: p });
    }
    // Unbalanced brackets at the end are left to Node.js, which reports them.
    if (inExpr) throw this.error("unterminated ${", this.i);
  }

  braceKind() {
    if (this.classPending) { this.classPending = false; return "class"; }
    const t = this.last;
    if (t.type === "start") return "block";
    if (t.type === "punct") {
      if ([";", "{", "}", ")", "=>", "case:"].includes(t.value)) return "block";
      return "object";
    }
    if (t.type === "word" && BLOCK_KEYWORDS.has(t.value)) return "block";
    return "object";
  }

  skipString(q) {
    const src = this.src;
    const s = this.i++;
    while (this.i < src.length && src[this.i] !== q) {
      if (src[this.i] === "\\") this.i++;
      else if (src[this.i] === "\n") throw this.error("unterminated string", s);
      this.i++;
    }
    if (this.i >= src.length) throw this.error("unterminated string", s);
    this.i++;
  }

  skipTemplate() {
    const src = this.src;
    const s = this.i++;
    while (this.i < src.length && src[this.i] !== "`") {
      if (src[this.i] === "\\") { this.i += 2; continue; }
      if (src[this.i] === "$" && src[this.i + 1] === "{") {
        this.i += 2;
        this.scanExpr();
        this.i++; // the closing `}`
        continue;
      }
      this.i++;
    }
    if (this.i >= src.length) throw this.error("unterminated template literal", s);
    this.i++;
  }

  // Scans the expression of a `${` (this.i just after it) to its `}`.
  scanExpr() {
    const saved = { last: this.last, prev: this.prev, classPending: this.classPending, casePending: this.casePending };
    this.last = { type: "start" };
    this.prev = { type: "start" };
    this.stack.push({ ch: "${", kind: "template" });
    this.scan(true);
    this.stack.pop();
    Object.assign(this, saved);
  }

  skipRegex() {
    const src = this.src;
    const s = this.i++;
    let inClass = false;
    while (this.i < src.length) {
      const c = src[this.i];
      if (c === "\n") throw this.error("unterminated regular expression", s);
      if (c === "\\") { this.i += 2; continue; }
      if (c === "[") inClass = true;
      else if (c === "]") inClass = false;
      else if (c === "/" && !inClass) break;
      this.i++;
    }
    this.i++;
    while (this.i < src.length && isIdChar(src[this.i])) this.i++;
  }
}

const BUILTINS = new Set(["cd", "export", "exit", "wait", "jobs", "fg", "bg", "alias", "unalias", "builtin", "env", "bashroom", "brushroom"]);
// A quoted name is an external command, also that of a built-in (PLAN 5.22).
const isBuiltin = (w) => w.type === "literal" && !w.quoted && BUILTINS.has(w.text);
// `alias -f NAME...` (PLAN 5.18): each NAME as NAME=${NAME}.
// Where the command of `env` (PLAN 5.21) begins in words (words[0] is env):
// after -i, -u NAME, -C DIR and NAME=value. Returns words.length when env
// has no command, and -1 for an option that env does not have.
const NAME_VALUE = /^[A-Za-z_][A-Za-z0-9_]*=/;
function envCommandAt(words) {
  let k = 1;
  while (k < words.length) {
    const w = words[k];
    if (w.type === "assign") { k++; continue; }
    if (w.type !== "literal" || w.quoted) break;
    if (w.text === "-i") k++;
    else if (w.text === "-u" || w.text === "-C") k += 2;
    else if (w.text.startsWith("-")) return -1;
    else if (NAME_VALUE.test(w.text)) k++;
    else break;
  }
  return Math.min(k, words.length);
}

const aliasF = (words) => words[0].text === "alias" && words[1]?.type === "literal" && !words[1].quoted && words[1].text === "-f";
const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

// Parses the command line whose `$` is at pos. Returns {items, background,
// end}, where end is the index of the newline that ends it (or the end of the
// source). items is a list of {op, stages}: op is null for the first, else
// "&&", "||" or ";" before it; stages is the pipeline, as {words, redirs}
// each. background is true for a `&` at the end. A word is {type:
// "literal", text}, {type: "expr", text}, {type: "template", text},
// {type: "home"} (a `~`, PLAN 5.43) or, in `export NAME=${...}`, {type:
// "assign", name, value}. The `NAME=value` words
// at the beginning of a stage (PLAN 5.12) are in its env, as {name, value}
// with value a word. A redirection is {fd, op, target, at}: op is "<",
// ">", ">>", "<$", ">$" or ">&" (2>&1, with target 1); target is a word, or
// the name of the variable for "<$" and ">$".
// room: stop at a `bashroom` after `NAME=value` words that begin the line
// (PLAN 5.52), and return {room: {assigns, at}}.
function parseCommandLine(sc, pos, room = false) {
  const src = sc.src;
  let i = pos + 1;
  const items = [];
  let op = null;
  let background = false;
  let stages = [];
  let words = [];
  let redirs = [];
  // word: {value, quoted, plain, pat, wild, at}: plain is the length of
  // the text before the first quoted part; pat is the text with \ before
  // the quoted characters that glob would take as wildcards, wild whether
  // a bare *, ? or [ is in it (PLAN 5.29), at where it begins.
  let word = null;
  let pending = null; // a redirection waiting for its word
  // Whether a word here can be a `NAME=value` before the command (PLAN 5.12).
  const beforeCommand = () => !pending && words.every((w) => w.type === "assign");
  const NAME_IS = /^([A-Za-z_][A-Za-z0-9_]*)=/;
  const finish = () => {
    if (!word) return;
    if (word.value.type === "join") return finishJoin();
    if (word.value.type === "assign" && word.value.value.type === "join") word.value.value.text = src.slice(word.at, i);
    const m = word.value.type === "literal" && beforeCommand() && NAME_IS.exec(word.value.text);
    // A pattern word (PLAN 5.29): {type: "literal", text, pattern, at}.
    if (word.wild && word.value.type === "literal" && isPattern(word.pat)) word.value = { ...word.value, pattern: word.pat, at: word.at };
    if (pending) { pending.target = word.value; redirs.push(pending); pending = null; }
    else if (m && m[0].length <= word.plain) words.push({ type: "assign", name: m[1], value: { type: "literal", text: word.value.text.slice(m[0].length) } });
    else words.push(word.quoted && word.value.type === "literal" ? { ...word.value, quoted: true } : word.value);
    word = null;
  };
  // A bare word joined with ${...} or a template literal (PLAN 5.36):
  // {type: "join", parts, text}, parts literals ({type: "literal", text,
  // pat}), exprs and templates; with pattern: true and at if a wildcard
  // is written outside quotes. In `NAME=...${x}`, the value is joined.
  const join = (part) => {
    const target = word.value.type === "assign" ? word.value : null;
    const v = target ? target.value : word.value;
    const j = v.type === "join" ? v : { type: "join", parts: [v.type === "literal" ? { type: "literal", text: v.text, pat: word.pat } : v] };
    const last = j.parts.at(-1);
    if (part.type === "literal" && last.type === "literal") { last.text += part.text; last.pat += part.pat; }
    else j.parts.push(part);
    if (target) target.value = j;
    else word.value = j;
  };
  const finishJoin = () => {
    const j = word.value;
    j.text = src.slice(word.at, i);
    if (word.wild && isPattern(j.parts.map((p) => (p.type === "literal" ? p.pat : "x")).join(""))) { j.pattern = true; j.at = word.at; }
    const first = j.parts[0];
    const m = first.type === "literal" && !j.pattern && beforeCommand() && NAME_IS.exec(first.text);
    if (pending) { pending.target = j; redirs.push(pending); pending = null; }
    else if (m && m[0].length <= word.plain) {
      const rest = first.text.length > m[0].length ? [{ ...first, text: first.text.slice(m[0].length) }] : [];
      words.push({ type: "assign", name: m[1], value: { type: "join", parts: [...rest, ...j.parts.slice(1)], text: j.text.slice(m[0].length) } });
    } else words.push(j);
    word = null;
  };
  const addLiteral = (text, at, quoted = false) => {
    if (word && word.value.type !== "literal") {
      if (!quoted && /[*?[]/.test(text)) word.wild = true;
      join({ type: "literal", text, pat: quoted ? escapePattern(text) : text });
      return;
    }
    if (!word) word = { value: { type: "literal", text: "" }, quoted: false, plain: 0, pat: "", wild: false, at };
    word.value.text += text;
    word.pat += quoted ? escapePattern(text) : text;
    if (!quoted && /[*?[]/.test(text)) word.wild = true;
    if (quoted) word.quoted = true;
    else if (!word.quoted) word.plain = word.value.text.length;
  };
  // Ends a command of the pipeline: the `NAME=value` words before it go
  // into its env (PLAN 5.12).
  const endStage = (at) => {
    const k = words.findIndex((w) => w.type !== "assign");
    if (k < 0) throw sc.error("NAME=value needs a command after it; to set an environment variable, write export NAME=value or env.NAME = value", at);
    stages.push({ words: words.slice(k), env: words.slice(0, k).map(({ name, value }) => ({ name, value })), redirs, at });
  };
  // The built-in that the words so far begin with (after `builtin`), or null.
  const headHere = () => {
    const at0 = words.length > 1 && isBuiltin(words[0]) && words[0].text === "builtin" ? 1 : 0;
    return words.length > at0 && isBuiltin(words[at0]) ? words[at0].text : null;
  };
  const addSpecial = (value, at) => {
    // `export NAME=${...}` (PLAN 5.4), `alias NAME=${...}` (5.18), and
    // `NAME=${...}` before a command (5.12).
    // (`builtin export NAME=${...}` too, PLAN 5.21.)
    const head = headHere();
    const at0 = words.length > 1 && isBuiltin(words[0]) && words[0].text === "builtin" ? 1 : 0;
    const exporting = head === "export" || head === "alias" || (head === "env" && envCommandAt(words.slice(at0)) === words.length - at0);
    const m = word && !word.quoted && word.value.type === "literal" && (head === "alias" ? /^([^\s=]+)=$/ : /^([A-Za-z_][A-Za-z0-9_]*)=$/).exec(word.value.text);
    if (m && (exporting || beforeCommand()) && !pending) {
      word = { value: { type: "assign", name: m[1], value }, quoted: true, plain: 0, pat: "", wild: false, at: word.at };
      return;
    }
    if (word) return join(value);
    word = { value, quoted: true, plain: 0, pat: "", wild: false, at };
  };
  while (i < src.length) {
    const c = src[i];
    if (room && !word && !pending && items.length === 0 && stages.length === 0 && words.length > 0 && words.every((w) => w.type === "assign") && /^bashroom(?=[ \t\r\n]|$)/.test(src.slice(i, i + 9))) {
      return { room: { assigns: words, at: i } };
    }
    if (c === "\n") break;
    if (isBlank(c) || c === "\r") { finish(); i++; continue; }
    if (c === "\\") {
      if (src[i + 1] === "\n") { finish(); i += 2; continue; }
      if (src[i + 1] === "\r" && src[i + 2] === "\n") { finish(); i += 3; continue; }
      if (i + 1 >= src.length) throw sc.error("'\\' at the end of the source", i);
      addLiteral(src[i + 1], i, true);
      i += 2;
      continue;
    }
    if (c === "'") {
      const e = src.indexOf("'", i + 1);
      const nl = src.indexOf("\n", i + 1);
      if (e < 0 || (nl >= 0 && nl < e)) throw sc.error("unterminated '...'", i);
      addLiteral(src.slice(i + 1, e), i, true);
      i = e + 1;
      continue;
    }
    if (c === '"') {
      let text = "";
      let j = i + 1;
      while (j < src.length && src[j] !== '"') {
        if (src[j] === "\n") throw sc.error('unterminated "..."', i);
        // As in bash, `\` escapes only these; before others it stays.
        if (src[j] === "\\" && '"\\$`'.includes(src[j + 1] ?? "")) { text += src[j + 1]; j += 2; continue; }
        if (src[j] === "\\" && src[j + 1] === "\n") { j += 2; continue; }
        text += src[j++];
      }
      if (j >= src.length) throw sc.error('unterminated "..."', i);
      addLiteral(text, i, true);
      i = j + 1;
      continue;
    }
    if (c === "$" && src[i + 1] === "{") {
      sc.i = i + 2;
      sc.inCommand++;
      try { sc.scanExpr(); } finally { sc.inCommand--; }
      const text = src.slice(i + 2, sc.i);
      if (text.trim() === "") throw sc.error("empty ${}", i);
      addSpecial({ type: "expr", text, src: i + 2 }, i);
      i = sc.i + 1;
      continue;
    }
    if (c === "`") {
      sc.i = i;
      sc.skipTemplate();
      addSpecial({ type: "template", text: src.slice(i, sc.i), src: i }, i);
      i = sc.i;
      continue;
    }
    if (c === "#" && !word) {
      while (i < src.length && src[i] !== "\n") i++;
      break;
    }
    if (c === "<" || c === ">") {
      // `2>` and `2>>`: a bare 2 just before the operator is the descriptor.
      let fd = c === "<" ? 0 : 1;
      if (word && word.value.type === "literal" && word.value.text === "2" && !word.quoted && c === ">") {
        fd = 2;
        word = null;
      }
      finish();
      if (pending) throw sc.error(`a redirection needs a file, a \${...} or a template literal after '${pending.op}'`, pending.at);
      const at = i;
      let op = c;
      i++;
      if (c === ">" && src[i] === ">") { op = ">>"; i++; }
      else if (src[i] === "$" && src[i + 1] !== "{") { op = c + "$"; i++; }
      else if (c === ">" && src[i] === "&") {
        // After `2>&1`, a blank, `;`, `|` or `&` may follow at once.
        if (fd === 2 && src[i + 1] === "1" && /[\s;|&]/.test(src[i + 2] ?? " ")) {
          redirs.push({ fd: 2, op: ">&", target: 1, at });
          i += 2;
          continue;
        }
        throw sc.error("only 2>&1 is supported of the '>&' redirections", at);
      } else if (c === "<" && src[i] === "<") {
        throw sc.error("'<<' (a here document) is not supported", at);
      }
      if (op === "<$" || op === ">$") {
        if (fd === 2) throw sc.error(`'2${op}' is not supported; use 2>&1 with ${op}`, at);
        if (!isBlank(src[i] ?? "")) {
          throw sc.error(`put a blank between '${op}' and the name of the variable; for a file named by an environment variable, write ${c} \`\${env.NAME}/x\``, at);
        }
        while (isBlank(src[i] ?? "")) i++;
        if (op === ">$" && src[i] === "[") {
          // `>$ [pattern]` (PLAN 5.11).
          const pattern = readPattern(sc, src, i, at);
          i = pattern.end;
          const after = src[i];
          if (after !== undefined && !/[ \t\r\n;&|]/.test(after)) throw sc.error("'>$ [...]': a blank, ';', '&', '|' or the end of the line must follow ']'", i);
          redirs.push({ fd, op, pattern, at });
          continue;
        }
        const m = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(src.slice(i));
        const after = src[i + (m ? m[0].length : 0)];
        if (!m || (after !== undefined && !/[ \t\r\n;&|]/.test(after))) {
          throw sc.error(`'${op}' needs the name of a variable`, at);
        }
        redirs.push({ fd, op, target: m[0], at });
        i += m[0].length;
        continue;
      }
      pending = { fd, op, at };
      continue;
    }
    if (c === "|" && src[i + 1] !== "|") {
      finish();
      if (pending) throw sc.error(`a redirection needs a file, a \${...} or a template literal after '${pending.op}'`, pending.at);
      if (words.length === 0) throw sc.error("a command is missing before '|'", i);
      endStage(i);
      words = [];
      redirs = [];
      i++;
      continue;
    }
    if ((c === "&" && src[i + 1] === "&") || (c === "|" && src[i + 1] === "|") || c === ";" || c === "&") {
      const sep = c === ";" || (c === "&" && src[i + 1] !== "&") ? c : c + c;
      finish();
      if (pending) throw sc.error(`a redirection needs a file, a \${...} or a template literal after '${pending.op}'`, pending.at);
      if (words.length === 0) throw sc.error(stages.length > 0 ? "a command is missing after '|'" : `a command is missing before '${sep}'`, i);
      endStage(i);
      items.push({ op, stages, at: i });
      stages = [];
      words = [];
      redirs = [];
      i += sep.length;
      // Only blanks and a comment may follow a `;` or `&` at the end.
      let j = i;
      while (j < src.length && (isBlank(src[j]) || src[j] === "\r")) j++;
      const atEnd = j >= src.length || src[j] === "\n" || src[j] === "#";
      if (sep === "&") {
        if (!atEnd) throw sc.error("'&' can stand only at the end of a command line", i - 1);
        background = true;
      }
      if (atEnd && (sep === "&" || sep === ";")) {
        while (i < src.length && src[i] !== "\n") i++;
        op = "end";
        break;
      }
      op = sep;
      continue;
    }
    if (c === "(" || c === ")") {
      throw sc.error(`'${c}' in a command line is not supported; quote it to pass it as text`, i);
    }
    // `~` alone or before `/`, at the start of a word or just after the `=`
    // of `NAME=` before a command or after export, is the home (PLAN 5.43):
    // a value joined with the rest of the word, as ${...}.
    if (c === "~" && /^[\s;|&<>/]?$/.test(src[i + 1] ?? "")) {
      const afterAssign = word && !word.quoted && word.value.type === "literal" && /^[A-Za-z_][A-Za-z0-9_]*=$/.test(word.value.text)
        && !pending && (beforeCommand() || headHere() === "export");
      if (!word || afterAssign) {
        if (sc.browser) throw sc.error("~ is not made in the browser runtime, as the page does not know the home of the server; write ${env.HOME} if the server shows HOME, or quote it ('~') to pass it as text", i);
        addSpecial({ type: "home" }, i);
        i++;
        continue;
      }
    }
    addLiteral(c, i);
    i++;
  }
  if (op !== "end") {
    finish();
    if (pending) throw sc.error(`a redirection needs a file, a \${...} or a template literal after '${pending.op}'`, pending.at);
    if (words.length === 0) {
      if (stages.length > 0) throw sc.error("a command is missing after '|'", pos);
      throw sc.error(op ? `a command is missing after '${op}'` : "empty command line", pos);
    }
    endStage(pos);
    items.push({ op, stages, at: i });
  }
  for (const item of items) checkPipeline(sc, item.stages, pos, background);
  const captures = items.flatMap((it) => it.stages.flatMap((st) => st.redirs.filter((r) => r.op === ">$")));
  if (captures.length > 1) throw sc.error("only one '>$' can be in a command line", captures[1].at);
  if (background && captures.length > 0 && captures[0].pattern) {
    throw sc.error("'>$ [...]' cannot be in a line with '&': use '>$ name &'", captures[0].at);
  }
  return { items, background, end: i };
}

// The pattern of `>$ [...]` at src[i] (PLAN 5.11): names, empty places, and
// last `...name` or `...` alone, as in the destructuring of JavaScript (a
// comma at the end adds no place). Returns {elements, rest, names, count,
// end}: elements are names or null (an empty place), rest is a name, true
// (`...`) or null, count is how many values it reads (Infinity with rest).
function readPattern(sc, src, i, at) {
  const bad = (why) => sc.error(`'>$ [...]': ${why}`, at);
  let close = i + 1;
  while (close < src.length && !"]\n[".includes(src[close])) close++;
  if (src[close] !== "]") throw bad(src[close] === "[" ? "a pattern in a pattern is not supported" : "']' is missing");
  const slots = src.slice(i + 1, close).split(",").map((x) => x.trim());
  if (slots.length > 1 && slots.at(-1) === "") slots.pop();
  if (slots.length === 1 && slots[0] === "") throw bad("write at least one name, or '...'");
  const elements = [];
  let rest = null;
  slots.forEach((x, k) => {
    const m = /^(\.\.\.)?\s*([A-Za-z_$][A-Za-z0-9_$]*)?$/.exec(x);
    if (!m || (m[1] === undefined && m[2] === undefined && x !== "")) {
      throw bad(`${x}: only names, empty places, '...name' and '...' can be in it (no members, defaults or nested patterns)`);
    }
    if (m[1] !== undefined) {
      if (k !== slots.length - 1) throw bad("'...' must be last");
      rest = m[2] ?? true;
    } else {
      elements.push(m[2] ?? null);
    }
  });
  const names = [...elements.filter((x) => x !== null), ...(typeof rest === "string" ? [rest] : [])];
  const twice = names.find((x, k) => names.indexOf(x) !== k);
  if (twice) throw bad(`${twice} is in it twice`);
  return { elements, rest, names, count: rest === null ? elements.length : Infinity, end: close + 1 };
}

// A built-in that only shows something, and so can be in a pipeline and
// take redirections (PLAN 5.21): jobs, and alias without definitions (bare
// names, no NAME=..., no -f). The others change the shell, which a command
// of a pipeline must not do.
const showsOnly = (words) => {
  const name = words[0].text;
  if (name === "jobs") return true;
  if (name !== "alias") return false;
  return words.slice(1).every((w) => w.type === "literal" && !w.text.includes("=") && !(w.text === "-f" && !w.quoted));
};

// The rules of a built-in command: words are those of the stage st, after
// `builtin` if it has one. generate checks them when it knows that the
// first word is the built-in, not a command function of that name in scope
// (PLAN 5.21).
function checkBuiltin(sc, words, st, stages, pos, background) {
  const name = words[0].text;
  // brushroom (PLAN 5.54): only `$ brushroom cmd ...`, which bashroomPipe
  // reads; what comes here has no command, or is not alone.
  if (name === "brushroom") {
    if (st.env.length > 0) throw sc.error("NAME=value before brushroom is not made yet (PLAN 5.54): set the variable in the bash text (X=1; cmd), or use bashroom", pos);
    if (words.length === 1) throw sc.error("brushroom needs a command of bash after it: $ brushroom cmd ...", pos);
    throw sc.error("brushroom is written as $ brushroom cmd ..., alone on its line", pos);
  }
  if (st.env.length > 0) throw sc.error(`the built-in command ${name} cannot take NAME=value before it`, pos);
  // cd changes the working directory of its stage there (PLAN 5.21), and
  // env runs a command.
  if (name === "cd" || name === "env") return;
  // bashroom (PLAN 5.44): a page has no terminal.
  if (name === "bashroom") {
    if (sc.browser) throw sc.error("bashroom is not made in the browser runtime, as the page has no terminal", pos);
    if (words.length > 1) throw sc.error("bashroom takes no arguments", pos);
  }
  if (aliasF(words)) {
    const names = words.slice(2);
    if (names.length === 0) throw sc.error("alias -f needs the names of command functions", pos);
    const bad = names.find((w) => w.type !== "literal" || w.quoted || !IDENTIFIER.test(w.text));
    if (bad) throw sc.error(`alias -f takes names of command functions, as bare words: ${bad.type === "literal" ? bad.text : "a ${...} or a template literal"} is not one; write NAME=\${...}`, pos);
  }
  const why = name === "alias" ? "alias that defines" : `the built-in command ${name}`;
  if (stages.length > 1 && !showsOnly(words)) throw sc.error(`${why} cannot be in a pipeline`, pos);
  if (st.redirs.length > 0 && !showsOnly(words)) throw sc.error(`${why} cannot take redirections`, pos);
  if (background) throw sc.error(`the built-in command ${name} cannot run in the background`, pos);
}

// The rules of a pipeline that parseCommandLine checks when it has read it.
function checkPipeline(sc, stages, pos, background) {
  stages.forEach((st, k) => {
    const count = (fd, ops) => st.redirs.filter((r) => r.fd === fd && ops.includes(r.op)).length;
    if (count(0, ["<", "<$"]) > 1) throw sc.error("more than one redirection of the input", pos);
    if (count(1, [">", ">>", ">$"]) > 1) throw sc.error("more than one redirection of the output", pos);
    if (count(2, [">", ">>", ">&"]) > 1) throw sc.error("more than one redirection of the standard error", pos);
    if (k > 0 && count(0, ["<", "<$"]) > 0) throw sc.error("only the first command of a pipeline can redirect its input", pos);
    if (k < stages.length - 1 && count(1, [">", ">>", ">$"]) > 0) throw sc.error("only the last command of a pipeline can redirect its output", pos);
  });
}

// The template of a stage that may run on the server of the browser
// runtime (PLAN 5.26): each word {lit: text} or {hole: true}, and each
// redirection {fd, op} with {lit} or {hole} for its file, or {page: true}
// for one that stays in the page. null if the name of the command is a
// hole: the server runs none of those.
function stageTemplate(st) {
  const lit = (w) => (w.type === "literal" ? { lit: w.text } : { hole: true });
  if (st.words[0].type !== "literal") return null;
  return {
    words: st.words.map(lit),
    redirs: st.redirs.map((r) => {
      if (r.op === ">$" || r.op === "<$") return { page: true };
      if (r.op === ">&") return { fd: 2, op: ">&" };
      return { fd: r.fd, op: r.op, ...lit(r.target) };
    }),
  };
}

const wordCode = (w, line) => {
  if (w.type === "assign") return `__shljs.assign(${JSON.stringify(w.name)}, ${wordCode(w.value, line)})`;
  if (w.type === "literal") return JSON.stringify(w.text);
  if (w.type === "home") return "__shljs.v(__shljs.home())";
  // One string (PLAN 5.36); the values are Values, to tell them from text.
  if (w.type === "join") return `__shljs.joined(__shljs_file, ${line}, ${joinParts(w, false)}, ${JSON.stringify(w.text)})`;
  // A mark, which transpile puts back, noting where it went for the source
  // map (PLAN 5.34).
  const text = w.src === undefined ? w.text : mark(w.src, w.text);
  if (w.type === "expr") return `__shljs.v((${text}))`;
  return `(${text})`;
};

// The `NAME=value` words before `bashroom` (PLAN 5.52): pairs of a name
// and the code of its value, which the runtime makes strings.
const roomEnv = (edit) => `[${edit.env.map((a) => `[${JSON.stringify(a.name)}, ${wordCode(a.value, edit.line)}]`).join(", ")}]`;

// The text of a bashroom line, whose values of NAME=value may have parts of
// the source (PLAN 5.34).
const roomText = (sc, edit, text) => {
  let parts;
  ({ text, parts } = unmark(sc.src, text));
  edit.parts = parts;
  return text;
};

// The parts of a joined word as an array: text, and Values. With pat, the
// text is as glob takes it, with \ before the quoted wildcards.
const joinParts = (w, pat) => `[${w.parts.map((p) => (p.type === "literal" ? JSON.stringify(pat ? p.pat : p.text) : p.type === "expr" || p.type === "home" ? wordCode(p) : `__shljs.v(${wordCode(p)})`)).join(", ")}]`;

// The JavaScript for a command line. how(name) tells how a name is declared
// where it stands (see scope.js).
// named(name) tells whether a bare first word calls a command function by
// its name there, or is looked up in namespaces when it runs (PLAN 5.20).
function generate(sc, edit, how, named) {
  if (edit.fn) return edit.fnText ?? (edit.arrow ? "async" : "async function ");
  if (edit.imp) return keepLines(sc.src.slice(edit.start, edit.end), "import ");
  // `$ bashroom cmd ... <$ x >$ y 2>$ z` (PLAN 5.46): the names not declared
  // there are declared with let, as with `>$` (PLAN 5.11). A constant (or an
  // import) is not assigned: the runtime checks that its value need not be
  // replaced (the input, or a data stream for the output).
  // `$ brushroom cmd ...` (PLAN 5.54).
  if (edit.brush) return `void await __shljs.brushroom(__shljs_file, ${edit.line}, ${JSON.stringify(edit.room)});`;
  if (edit.io) {
    const fresh = [];
    const fixed = [];
    for (const { fd, name } of edit.io) {
      const kind = how(name);
      if (kind === "const" || kind === "import") fixed.push(`${fd}: ${JSON.stringify(name)}`);
      else if (!kind && !fresh.includes(name)) fresh.push(name);
    }
    if (edit.body && fresh.length > 0) {
      throw sc.error(`bashroom: ${fresh.join(", ")} ${fresh.length > 1 ? "are" : "is"} not declared; in the body of a control statement without braces, declare ${fresh.length > 1 ? "them" : "it"} before (let ${fresh.join(", ")};) or put the command line in a block { ... }`, edit.at);
    }
    const pairs = edit.io.map(({ fd, name }) => `${fd}: ${name}`).join(", ");
    const set = edit.io.filter(({ fd }) => !fixed.some((f) => f.startsWith(`${fd}:`))).map(({ fd, name }) => `${fd}: ${name}`).join(", ");
    const call = `await __shljs.bashroomIO(__shljs_file, ${edit.line}, ${JSON.stringify(edit.room)}, { ${pairs} }, { ${fixed.join(", ")} }${edit.bg || edit.env ? `, ${edit.bg}` : ""}${edit.env ? `, ${roomEnv(edit)}` : ""})`;
    const decl = fresh.length > 0 ? `let ${fresh.join(", ")}; ` : "";
    // void: the line has no value, which the interactive mode would show
    // (the object that bashroomIO returns); and the line before cannot call
    // it, as it could a line that begins with `(`.
    if (set === "") return roomText(sc, edit, `${decl}void ${call};`);
    return roomText(sc, edit, `${decl}void ({ ${set} } = ${call});`);
  }
  // `$ bashroom cmd ... |$ f` (PLAN 5.45): the head and the end of f.
  if (edit.room !== undefined) return roomText(sc, edit, `await __shljs.bashroomPipe(__shljs_file, ${edit.line}, ${JSON.stringify(edit.room)}, ${edit.env ? roomEnv(edit) : "null"}, `);
  if (edit.roomEnd) return edit.roomEnd;
  const { cmd, line } = edit;
  let capture = null;
  const templates = [];
  // The code of a word of a command or of the file of a redirection: a
  // pattern word is expanded by the command function glob in scope (PLAN
  // 5.29).
  const word = (w) => {
    if (!w.pattern) return wordCode(w, line);
    if (sc.browser) throw sc.error(`${w.text}: glob is not made in the browser runtime yet; quote the word to pass it as text`, w.at);
    if (typeof named("glob") !== "string") {
      // A joined word keeps its ${...} out of the quotes (PLAN 5.36).
      const quoteIt = w.type === "join" ? "put its wildcards in quotes" : `quote it ('${w.text}')`;
      // One import a line, to copy (S9's review, #78).
      const imports = ["shljs", "bash_like", "zsh_like"].map((n) => `  import command { ${n} as glob } from "shljs/glob";`).join("\n");
      // In the interactive mode an input cannot import: the rc file can
      // (PLAN 5.30, S9's review of #79).
      // --norc without an rc file of one's own: the standard rc file has a
      // glob (S9's review of #79).
      if (sc.rcHint?.norc && !sc.rcHint.exists) {
        throw sc.error(`${w.text} is a pattern, but no glob is in scope: --norc leaves out the standard rc file, which imports one. Start shljs without --norc, or ${quoteIt} to pass it as text.`, w.at);
      }
      throw sc.error(`${w.text} is a pattern, but no glob is in scope. Add one of these${sc.rcHint ? ` to the rc file (${sc.rcHint.path})${sc.rcHint.norc ? ", and start shljs without --norc" : ", and start shljs again"}` : ""}:\n${imports}\nor ${quoteIt} to pass it as text. How they differ: docs/REFERENCE.md, section 20.`, w.at);
    }
    if (w.type === "join") return `__shljs.joinedPattern(glob, __shljs_file, ${line}, ${joinParts(w, true)}, ${JSON.stringify(w.text)})`;
    return `__shljs.pattern(glob, ${JSON.stringify(w.pattern)}, ${JSON.stringify(w.text)})`;
  };
  // The code of the word that names the command of a stage, not a built-in
  // (PLAN 5.18, 5.20).
  const command = (w) => {
    if (w.type === "literal" && w.quoted) return `__shljs.v(${JSON.stringify(w.text)})`;
    if (w.type === "join" && !w.pattern) return `__shljs.v(${word(w)})`;
    const kind = w.type === "literal" && IDENTIFIER.test(w.text) ? named(w.text) : null;
    if (typeof kind === "string") return `__shljs.named(${JSON.stringify(w.text)}, ${w.text})`;
    if (kind?.variable) {
      sc.warnings.push([line, `${w.text} is a variable that holds a command function, which a command line does not call by name; call it as \${${w.text}}, or this runs the external command ${w.text}`]);
      return word(w);
    }
    if (kind) return `__shljs.lookup(${JSON.stringify(w.text)}, [${kind.spaces.join(", ")}])`;
    return word(w);
  };
  // The words of `env ...` (PLAN 5.21): its options and NAME=value, then
  // the command, which is named as the first word of a stage is: a command
  // function in scope, a built-in (cd, jobs and alias that shows only), an
  // alias when it runs, a namespace, an external command.
  const envWords = (ws, st) => {
    const at = envCommandAt(ws);
    if (at < 0) {
      const bad = ws.find((w, k) => k > 0 && w.type === "literal" && !w.quoted && w.text.startsWith("-") && !["-i", "-u", "-C"].includes(w.text));
      throw sc.error(`env: ${bad.text} is not supported; env takes -i, -u NAME, -C DIR and NAME=value`, edit.start);
    }
    const out = [`__shljs.builtin("env")`];
    for (let k = 1; k < at; k++) {
      const w = ws[k];
      if (w.type === "literal" && !w.quoted && (w.text === "-u" || w.text === "-C")) {
        if (k + 1 >= at && !(k + 1 < ws.length)) throw sc.error(`env: ${w.text} needs ${w.text === "-u" ? "a NAME" : "a DIR"} after it`, edit.start);
        out.push(JSON.stringify(w.text), word(ws[++k]));
      } else if (w.type === "literal" && !w.quoted && NAME_VALUE.test(w.text)) {
        const n = w.text.slice(0, w.text.indexOf("="));
        out.push(`__shljs.assign(${JSON.stringify(n)}, ${JSON.stringify(w.text.slice(n.length + 1))})`);
      } else {
        out.push(word(w));
      }
    }
    if (at >= ws.length) return out;
    const c = ws[at];
    if (isBuiltin(c) && typeof named(c.text) !== "string") {
      const rest = ws.slice(at);
      if (!(c.text === "cd" || showsOnly(rest))) throw sc.error(`env cannot run the built-in command ${c.text}${c.text === "alias" ? " that defines" : ""}`, edit.start);
      out.push(`__shljs.builtin(${JSON.stringify(c.text)})`);
    } else {
      out.push(command(c));
    }
    for (const w of ws.slice(at + 1)) out.push(word(w));
    return out;
  };
  const pipeline = (item) => item.stages.map((st) => {
    // The built-in that the stage runs, if it runs one: its words (after
    // `builtin`), else null. A command function of the same name in scope
    // comes first (PLAN 5.21); a quoted name is not a built-in (5.22).
    let words0 = st.words;
    const head = words0[0];
    if (isBuiltin(head) && head.text === "builtin" && typeof named("builtin") !== "string") {
      const next = words0[1];
      if (!next || !isBuiltin(next) || next.text === "builtin") {
        throw sc.error(`builtin takes the name of a built-in command (${[...BUILTINS].filter((b) => b !== "builtin").join(", ")})${next?.type === "literal" ? `, not ${next.text}` : ""}`, edit.start);
      }
      words0 = words0.slice(1);
    } else if (isBuiltin(head) && typeof named(head.text) === "string") {
      words0 = null;
      if (st.words.some((w, k) => k > 0 && w.type === "assign") || aliasF(st.words)) {
        throw sc.error(`${head.text} is a command function here; NAME=\${...} and -f work only for the built-in ${head.text} (write builtin ${head.text} for it)`, edit.start);
      }
    } else if (!isBuiltin(head)) {
      words0 = null;
    }
    if (words0) checkBuiltin(sc, words0, st, item.stages, edit.start, cmd.background);
    // A built-in runs in the page (PLAN 5.26).
    stageTemplates.push(words0 ? null : stageTemplate(st));
    // A quoted first word is a value, as `${"..."}`, so that no alias
    // replaces it (PLAN 5.18).
    // A bare word that names a command function in scope (or of
    // `import command`) calls it, unless an alias of that name replaces it
    // when it runs (PLAN 5.20).
    const first = (w) => (words0 ? `__shljs.builtin(${JSON.stringify(w.text)})` : command(w));
    const ws = words0 ?? st.words;
    // The values of export and alias are text (PLAN 5.29).
    const textOnly = words0 !== null && (ws[0].text === "export" || ws[0].text === "alias");
    let words;
    if (words0 && ws[0].text === "env") {
      words = envWords(ws, st);
    } else {
      words = words0 && aliasF(ws)
        ? [first(ws[0]), ...ws.slice(2).map((w) => `__shljs.assign(${JSON.stringify(w.text)}, __shljs.v((${w.text})), true)`)]
        : ws.map((w, k) => (k === 0 ? first(w) : textOnly ? wordCode(w, line) : word(w)));
    }
    const redirs = st.redirs.map((r) => {
      if (r.op === ">$") { capture = r; return `{ fd: 1, op: ">$" }`; }
      if (r.op === "<$") return `{ fd: 0, op: "<$", target: __shljs.v(${r.target}) }`;
      if (r.op === ">&") return `{ fd: 2, op: ">&", target: 1 }`;
      return `{ fd: ${r.fd}, op: ${JSON.stringify(r.op)}, target: ${word(r.target)} }`;
    });
    // `NAME=value` before the command (PLAN 5.12), with the redirections.
    redirs.unshift(...st.env.map((e) => `{ op: "env", name: ${JSON.stringify(e.name)}, target: ${wordCode(e.value, line)} }`));
    return `[${words.join(", ")}], [${redirs.join(", ")}]`;
  });
  const argsOf = (stages) => `${stages[0]}${stages.length > 1 ? `, [${stages.slice(1).map((x) => `[${x}]`).join(", ")}]` : ""}`;
  // (pipeline sets capture, so these come first.)
  let stageTemplates;
  const pipelines = cmd.items.map((item) => {
    stageTemplates = [];
    const code = pipeline(item);
    templates.push(stageTemplates);
    return code;
  });
  sc.templates?.push({ line, items: templates });
  // A list: each pipeline as a function, so that its words are worked out
  // only when it runs (PLAN 5.4).
  const items = () => `[${cmd.items.map((item, k) => `[${JSON.stringify(item.op)}, () => [${argsOf(pipelines[k])}]]`).join(", ")}]`;
  // The text of a `&` line, for jobs (PLAN 5.7).
  const shown = () => JSON.stringify(sc.src.slice(edit.start + 1, edit.end).trim().replace(/\s*&\s*(#.*)?$/, ""));
  let text;
  if (capture) {
    // `>$ name` and `>$ [pattern]` (PLAN 5.11): the names that are not
    // declared where the line stands are declared on it with let.
    const names = capture.pattern ? capture.pattern.names : [capture.target];
    const fresh = [];
    for (const name of names) {
      const kind = how(name);
      if (kind === "const" || kind === "import") {
        throw sc.error(`'>$': ${name} is a ${kind === "import" ? "binding of an import" : "constant"}`, capture.at);
      }
      // kind "switch": declared in a block around the switch (scope.js).
      if (!kind) fresh.push(name);
    }
    // A body without braces cannot declare (PLAN 5.13).
    if (edit.body && fresh.length > 0) {
      throw sc.error(`'>$': ${fresh.join(", ")} ${fresh.length > 1 ? "are" : "is"} not declared; in the body of a control statement without braces, declare ${fresh.length > 1 ? "them" : "it"} before (let ${fresh.join(", ")};) or put the command line in a block { ... }`, capture.at);
    }
    const decl = fresh.length > 0 ? `let ${fresh.join(", ")}; ` : "";
    if (capture.pattern) {
      const p = capture.pattern;
      const rest = p.rest === null ? [] : [p.rest === true ? "...[]" : `...${p.rest}`];
      const target = `[${[...p.elements.map((x) => x ?? ""), ...rest].join(", ")}${p.rest === null && p.elements.at(-1) === null ? "," : ""}]`;
      const count = p.count === Infinity ? "Infinity" : String(p.count);
      text = `${decl}await __shljs.capture(__shljs_file, ${line}, ${items()}, { count: ${count}, assign: (__shljs_v) => { ${target} = __shljs_v; } });`;
    } else if (cmd.background) {
      text = `${decl}__shljs.background(__shljs_file, ${line}, ${items()}, ${shown()}, (__shljs_s) => { ${capture.target} = __shljs_s; });`;
    } else {
      text = `${decl}await __shljs.capture(__shljs_file, ${line}, ${items()}, { set: (__shljs_s) => { ${capture.target} = __shljs_s; } });`;
    }
  } else if (cmd.items.length > 1 || cmd.background) {
    const fn = cmd.background ? "background" : "list";
    text = `${fn === "background" ? "" : "await "}__shljs.${fn}(__shljs_file, ${line}, ${items()}${fn === "background" ? `, ${shown()}` : ""});`;
  } else {
    text = `await __shljs.run(__shljs_file, ${line}, ${argsOf(pipelines[0])});`;
  }
  // The body of a control statement without braces: one statement (PLAN 5.13).
  if (edit.body) text = `{ ${text} }`;
  // The parts of the source in the text (PLAN 5.34), before keepLines, which
  // counts their newlines.
  let parts;
  ({ text, parts } = unmark(sc.src, text));
  edit.parts = parts;
  return keepLines(sc.src.slice(edit.start, edit.end), text);
}

// Adds the newlines that text lacks against the source it replaces, so that
// the lines that follow stay where they were.
function keepLines(original, text) {
  const count = (s) => (s.match(/\n/g) || []).length;
  return text + "\n".repeat(Math.max(0, count(original) - count(text)));
}

// Transpiles a ShlJS source to an ES module. runtimeUrl is the URL of
// src/runtime.js; file is the name used in messages; warn(message) gets the
// warnings ("file:line: ...").
//
// With repl, it transpiles an input of the interactive mode (PLAN 5.6):
// there is no prelude (the runtime is in the context as __shljs), known has
// the names of the async functions of the earlier inputs, and it returns
// {code, top}, top telling which names declared at the top level are async
// functions.
//
// With rcDir too, the input is the rc file (PLAN 5.20), in that directory:
// its import declarations at the top level become `await import(...)` at
// the head, and a relative path in them or in `import("./...")` is resolved
// from rcDir.
//
// With templates (an array), it pushes there the templates of its command
// lines, for the server of the browser runtime (PLAN 5.26): {line, items},
// items having, for each pipeline of the line, the template of each stage
// (see stageTemplate).
//
// With rcHint ({path, norc, exists}), an input of the interactive mode: its errors
// name the rc file, where imports go (PLAN 5.30).
//
// With browser, it is for the browser runtime, where a pattern word is an
// error (PLAN 5.29).
//
// With sourceUrl (the URL of src), the module ends with a source map, whose
// source is sourceUrl (PLAN 5.34). Not for the interactive mode.
export function transpile(src, { file = "<input>", runtimeUrl, warn = () => {}, repl = false, known = null, knownCommands = null, declared = null, rcDir = null, rcHint = null, templates = null, browser = false, sourceUrl = null }) {
  const sc = new Scanner(src, file);
  sc.templates = templates;
  sc.browser = browser;
  sc.rcHint = repl && rcDir === null ? rcHint : null;
  let edits;
  try {
    edits = sc.run();
  } catch (e) {
    if (e instanceof TranspileError) e.incomplete = INCOMPLETE.test(e.message.replace(/^.*?:\d+: /, ""));
    throw e;
  }
  // Joins the source with texts in place of the edits, and inserts the
  // texts of inserts ([position, text], positions outside the edits; or
  // [start, text, end], which replaces what is between).
  // With points (an array), it pushes there where the parts of the output
  // came from in src, for the source map (PLAN 5.34): copied text at each
  // word, an edit or an insert at its start, and the parts of src in an
  // edit (its parts, from generate) at each word, the rest of the edit
  // after them at its start again.
  const join = (texts, inserts = [], points = null) => {
    const all = [
      ...edits.map((e, k) => ({ start: e.start, end: e.end, text: texts[k], parts: e.parts })),
      ...inserts.map(([pos, text, end = pos]) => ({ start: pos, end, text })),
    ].sort((a, b) => a.start - b.start);
    let out = "";
    let at = 0;
    const copy = (end) => {
      points && copyPoints(points, src, at, end, out.length);
      out += src.slice(at, end);
    };
    for (const e of all) {
      copy(e.start);
      if (points) {
        points.push([out.length, e.start]);
        for (const [offset, from, len] of e.parts ?? []) {
          if (offset + len > e.text.length) continue;
          copyPoints(points, src, from, from + len, out.length + offset);
          points.push([out.length + offset + len, e.start]);
        }
      }
      out += e.text;
      at = e.end;
    }
    copy(src.length);
    return out;
  };
  // Read the source with each command line as a call, to find out where
  // names are declared, which functions become async and where `await` goes.
  const fnEdits = edits.filter((e) => e.fn);
  // A line that ends in `&` is not waited for (PLAN 5.36): `__shljs_cmd(k,
  // 0)`, which makes no function async, unless an `await` is written in a
  // ${...} or a template literal of it, not elsewhere (S9's review, #108).
  const exprs = (x) => (Array.isArray(x) ? x.flatMap(exprs)
    : x && typeof x === "object" ? (x.type === "expr" || x.type === "template" ? [x.text] : Object.values(x).flatMap(exprs))
      : []);
  const waits = (e) => !e.cmd.background || exprs(e.cmd.items).some((t) => /\bawait\b/.test(t));
  // `$ bashroom cmd ... |$ f` (PLAN 5.45) is `__shljs_cmd(k, 1, f)`, waited
  // for, with f read as JavaScript.
  const shapes = edits.map((e, k) => (e.fn ? (e.fnText ?? (e.arrow ? "async" : "async function "))
    : e.io ? `__shljs_cmd(${k});`
      : e.room !== undefined ? `__shljs_cmd(${k}, 1, `
      : e.roomEnd ? e.roomEnd
        : keepLines(src.slice(e.start, e.end), e.imp ? "import " : `__shljs_cmd(${k}${waits(e) ? "" : ", 0"});`)));
  // A position in src as one in the shape.
  const toShape = (pos) => {
    let delta = 0;
    edits.forEach((e, k) => { if (e.end <= pos) delta += shapes[k].length - (e.end - e.start); });
    return pos + delta;
  };
  let found, named, hoisted, commands, exprCommands, top, topKinds, topCommands, imports, dynImports, asyncInserts, warnings, errors;
  const shape = join(shapes);
  try {
    ({ found, named, hoisted, commands, exprCommands, top, topKinds, topCommands, imports, dynImports, inserts: asyncInserts, warnings, errors } = analyze(
      shape, new Set(fnEdits.map((e) => toShape(e.start))), known,
      new Set(edits.filter((e) => e.imp).map((e) => toShape(e.start))), knownCommands, declared,
    ));
  } catch (e) {
    if (e instanceof SyntaxError && e.loc) {
      const incomplete = (e.raisedAt ?? e.pos) >= shape.trimEnd().length || /^Unterminated/.test(e.message);
      throw new TranspileError(`${file}:${e.loc.line}: ${e.message.replace(/ \(\d+:\d+\)$/, "")}`, e.loc.line, incomplete);
    }
    throw e;
  }
  if (errors.length > 0) {
    const [line, message] = errors.sort((a, b) => a[0] - b[0])[0];
    throw new TranspileError(`${file}:${line}: ${message}`, line);
  }
  // An input of the interactive mode: Node.js's repl cannot run an import
  // declaration, and read `import command` again to say so, which threw
  // (PLAN 5.30).
  if (repl && rcDir === null && imports.length > 0) {
    const line = imports[0].loc.start.line;
    const where = rcHint ? ` (${rcHint.path})` : "";
    throw new TranspileError(`${file}:${line}: an input of the interactive mode cannot have import declarations. Put them in the rc file${where}, which import command needs; await import("module") gives values, not names that command lines call (docs/REFERENCE.md, section 14)`, line);
  }
  const texts = edits.map((e, k) => generate(sc, e, found.get(k) ?? (() => null), named.get(k) ?? (() => null)));
  // After generate, which adds the warnings of the names of commands.
  for (const [line, message] of [...sc.warnings, ...warnings].sort((a, b) => a[0] - b[0])) warn(`${file}:${line}: ${message}`);
  // A position in the shape (the source with the calls) as one in src.
  const toSource = (pos) => {
    let delta = 0;
    edits.forEach((e, k) => {
      const shapeEnd = e.end + delta + (shapes[k].length - (e.end - e.start));
      if (shapeEnd <= pos) delta += shapes[k].length - (e.end - e.start);
    });
    return pos - delta;
  };
  // `{ let x; switch (...) { ... } }`, on the lines of the switch.
  const inserts = hoisted().flatMap(([start, end, names]) => [
    [toSource(start), `{ let ${names.join(", ")}; `],
    [toSource(end), " }"],
  ]);
  for (const [pos, text] of asyncInserts) inserts.push([toSource(pos), text]);
  // The mark of each command function, at the head of the scope where it is
  // declared (it is hoisted there), or in the prelude at the top level.
  let marks = "";
  for (const { name, at, line } of commands) {
    if (at === null) throw new TranspileError(`${file}:${line}: a command function cannot be declared directly in a case of a switch; put it in a block`, line);
    if (at === "prelude") marks += `__shljs.command(${name}); `;
    else inserts.push([toSource(at), ` __shljs.command(${name});`]);
  }
  // A command function that is an expression (PLAN 5.23, 5.32): marked by
  // commandValue, which gives it back, with the name that JavaScript would
  // give an arrow function where it stands.
  for (const { start, end, name } of exprCommands) {
    const k = edits.findIndex((e) => e.fn && toShape(e.start) === start);
    texts[k] = `__shljs.commandValue(${edits[k].fnText ?? (edits[k].arrow ? "async" : "async function ")}`;
    inserts.push([toSource(end), name ? `, ${JSON.stringify(name)})` : ")"]);
  }
  let head = "";
  if (repl && rcDir !== null) {
    // A node of the shape as [start, end] in src, if it is outside the
    // command lines (else null).
    const inSource = (node) => {
      const at = [toSource(node.start), toSource(node.end)];
      return src.slice(...at) === shape.slice(node.start, node.end) ? at : null;
    };
    const spec = (s) => JSON.stringify(rcSpecifier(s, rcDir));
    for (const decl of imports) {
      let start = toSource(decl.start);
      const end = toSource(decl.end);
      // `import command`: its edit (`import `) goes too.
      const k = edits.findIndex((e) => e.imp && e.start === start);
      if (k >= 0) { texts[k] = keepLines(src.slice(edits[k].start, edits[k].end), ""); start = edits[k].end; }
      head += `${importCode(decl, spec)} `;
      inserts.push([start, keepLines(src.slice(start, end), ""), end]);
    }
    for (const literal of dynImports) {
      const at = inSource(literal);
      if (at && rcSpecifier(literal.value, rcDir) !== literal.value) inserts.push([at[0], spec(literal.value), at[1]]);
    }
  }
  const points = sourceUrl === null || repl ? null : [];
  const out = join(texts, inserts, points);
  if (repl) return { code: head + marks + out, top, topKinds: topKinds(), topCommands };
  // The prelude goes on the first line, so that line numbers stay the same.
  const prelude = `import * as __shljs from ${JSON.stringify(runtimeUrl)}; const __shljs_file = ${JSON.stringify(file)}; ${marks}`;
  // The line of `#!` gives way to the prelude.
  const cut = out.startsWith("#!") ? (out.indexOf("\n") < 0 ? out.length : out.indexOf("\n")) : 0;
  const code = prelude + out.slice(cut);
  if (points === null) return code;
  // The points of out as points of code; the prelude comes from the start
  // of src.
  const moved = [[0, 0]];
  for (const [at, from] of points) if (at >= cut) moved.push([at - cut + prelude.length, from]);
  return code + sourceMapComment(code, src, moved, sourceUrl);
}

// A specifier of an import of the rc file, resolved from its directory rcDir
// (PLAN 5.20): a relative path becomes a file URL; a package (or `#name`)
// gets the prefix shljs-rc:, which the hooks (src/hooks.js) resolve as if the
// rc file imported it. Other specifiers stay: URLs, absolute paths, builtin
// modules and the modules of ShlJS ("shljs", "shljs/glob", "shljs/server").
export const RC_PREFIX = "shljs-rc:";
function rcSpecifier(s, rcDir) {
  if (/^\.\.?\//.test(s)) return pathToFileURL(resolve(rcDir, s)).href;
  if (s === "shljs" || s === "shljs/glob" || s === "shljs/server" || s.startsWith("/") || s.includes(":") || isBuiltinModule(s)) return s;
  return RC_PREFIX + s;
}

// An import declaration of the rc file as `await import(...)` (PLAN 5.20);
// spec(value) gives the specifier as code.
function importCode(decl, spec) {
  const key = (n) => (n.type === "Identifier" ? n.name : JSON.stringify(n.value));
  const attributes = (decl.attributes ?? []).map((a) => `${key(a.key)}: ${JSON.stringify(a.value.value)}`);
  const call = `await import(${spec(decl.source.value)}${attributes.length > 0 ? `, { with: { ${attributes.join(", ")} } }` : ""})`;
  const def = decl.specifiers.find((s) => s.type === "ImportDefaultSpecifier")?.local.name;
  const ns = decl.specifiers.find((s) => s.type === "ImportNamespaceSpecifier")?.local.name;
  const named = decl.specifiers.filter((s) => s.type === "ImportSpecifier").map((s) => `${key(s.imported)}: ${s.local.name}`);
  if (ns) return `const ${ns} = ${call}${def ? `, ${def} = ${ns}.default` : ""};`;
  if (def || named.length > 0) return `const { ${[...(def ? [`default: ${def}`] : []), ...named].join(", ")} } = ${call};`;
  return `${call};`;
}
