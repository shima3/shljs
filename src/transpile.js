// The transpiler of shljs: it finds the command lines in a source and turns
// each into a call of the runtime, keeping every other character as it is.
// The plan is in docs/PLAN-ja.md (3.1 and 4.2). Stage 1: a command line is
// one external command with arguments; redirections, pipes and operators
// are errors until their stages.

export class TranspileError extends Error {
  constructor(message, line) {
    super(message);
    this.name = "TranspileError";
    this.line = line;
  }
}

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
    this.casePending = -1; // depth of a `case`/`default` waiting for its `:`
    this.doPending = []; // by depth, the `do`s whose `while` has not come
    this.edits = [];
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
  // (a word, a quote or an option) rather than as JavaScript (`$ = 1`,
  // `$ (x)`, `$ in o`).
  looksLikeCommand(pos) {
    let j = pos;
    while (j < this.src.length && isBlank(this.src[j])) j++;
    const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(this.src.slice(j, j + 20));
    if (m) return !["in", "of", "instanceof"].includes(m[0]);
    return /^['"\-]/.test(this.src[j] ?? "");
  }

  // At a line start (pos is just after a newline, or 0): a command line?
  atLineStart(pos) {
    let j = pos;
    while (j < this.src.length && isBlank(this.src[j])) j++;
    if (this.src[j] !== "$" || !isBlank(this.src[j + 1] ?? "")) return false;
    const kind = this.lineKind();
    if (kind === "js") return false;
    if (kind === "body") {
      throw this.error("a command line cannot be the body of a control statement without braces; put it in a block { ... }", j);
    }
    const cmd = parseCommandLine(this, j);
    this.edits.push({ start: j, end: cmd.end, text: generate(this, cmd, j) });
    this.i = cmd.end;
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
  scan(inExpr) {
    const src = this.src;
    const depth = this.stack.length;
    while (this.i < src.length) {
      const c = src[this.i];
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
        // `$ ` in the middle of the line, where a statement begins: as the
        // body of a control statement, or where it looks like a command.
        if (word === "$" && isBlank(src[this.i] ?? "")) {
          const kind = this.lineKind();
          if (kind === "body" || (kind === "command" && this.looksLikeCommand(this.i))) {
            throw this.error("a command line begins its own line; put it in a block: if (c) {, a new line, $ ..., a new line, }", s);
          }
        }
        // Each `do` waits for its `while`, which has no body.
        if (word === "do") this.doPending[this.stack.length] = (this.doPending[this.stack.length] ?? 0) + 1;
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

// Parses the command line whose `$` is at pos. Returns {words, end}, where
// end is the index of the newline that ends it (or the end of the source).
// A word is {type: "literal", text}, {type: "expr", text} or
// {type: "template", text}.
function parseCommandLine(sc, pos) {
  const src = sc.src;
  let i = pos + 1;
  const words = [];
  let word = null; // {parts: [...], hasLiteral, special}
  const finish = () => {
    if (word) words.push(word.value);
    word = null;
  };
  const addLiteral = (text, at) => {
    if (word && word.value.type !== "literal") throw sc.error("join a ${...} or a template literal with other text in a template literal: `a${x}b`", at);
    if (!word) word = { value: { type: "literal", text: "" } };
    word.value.text += text;
  };
  const addSpecial = (value, at) => {
    if (word) throw sc.error("join a ${...} or a template literal with other text in a template literal: `a${x}b`", at);
    word = { value };
  };
  while (i < src.length) {
    const c = src[i];
    if (c === "\n") break;
    if (isBlank(c) || c === "\r") { finish(); i++; continue; }
    if (c === "\\") {
      if (src[i + 1] === "\n") { finish(); i += 2; continue; }
      if (src[i + 1] === "\r" && src[i + 2] === "\n") { finish(); i += 3; continue; }
      if (i + 1 >= src.length) throw sc.error("'\\' at the end of the source", i);
      addLiteral(src[i + 1], i);
      i += 2;
      continue;
    }
    if (c === "'") {
      const e = src.indexOf("'", i + 1);
      const nl = src.indexOf("\n", i + 1);
      if (e < 0 || (nl >= 0 && nl < e)) throw sc.error("unterminated '...'", i);
      addLiteral(src.slice(i + 1, e), i);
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
      addLiteral(text, i);
      i = j + 1;
      continue;
    }
    if (c === "$" && src[i + 1] === "{") {
      sc.i = i + 2;
      sc.scanExpr();
      const text = src.slice(i + 2, sc.i);
      if (text.trim() === "") throw sc.error("empty ${}", i);
      addSpecial({ type: "expr", text }, i);
      i = sc.i + 1;
      continue;
    }
    if (c === "`") {
      sc.i = i;
      sc.skipTemplate();
      addSpecial({ type: "template", text: src.slice(i, sc.i) }, i);
      i = sc.i;
      continue;
    }
    if (c === "#" && !word) {
      while (i < src.length && src[i] !== "\n") i++;
      break;
    }
    if ("|&;<>()".includes(c)) {
      throw sc.error(`'${c}' in a command line is not supported yet (stage 1 runs one command); quote it to pass it as text`, i);
    }
    if (c === "*" || c === "?") {
      throw sc.error(`'${c}' (glob) in a command line is not supported yet; quote it to pass it as text`, i);
    }
    addLiteral(c, i);
    i++;
  }
  finish();
  if (words.length === 0) throw sc.error("empty command line", pos);
  return { words, end: i };
}

function generate(sc, cmd, pos) {
  const line = sc.lineAt(pos);
  const words = cmd.words.map((w) => {
    if (w.type === "literal") return JSON.stringify(w.text);
    if (w.type === "expr") return `__shljs.v((${w.text}))`;
    return `(${w.text})`;
  });
  let text = `await __shljs.run(__shljs_file, ${line}, [${words.join(", ")}]);`;
  // Keep the lines of the source where they were.
  const count = (s) => (s.match(/\n/g) || []).length;
  const missing = count(sc.src.slice(pos, cmd.end)) - count(text);
  text += "\n".repeat(Math.max(0, missing));
  return text;
}

// Transpiles a shljs source to an ES module. runtimeUrl is the URL of
// src/runtime.js; file is the name used in messages.
export function transpile(src, { file = "<input>", runtimeUrl }) {
  const sc = new Scanner(src, file);
  const edits = sc.run();
  let out = "";
  let at = 0;
  for (const e of edits) {
    out += src.slice(at, e.start) + e.text;
    at = e.end;
  }
  out += src.slice(at);
  // The prelude goes on the first line, so that line numbers stay the same.
  const prelude = `import * as __shljs from ${JSON.stringify(runtimeUrl)}; const __shljs_file = ${JSON.stringify(file)}; `;
  if (out.startsWith("#!")) {
    const nl = out.indexOf("\n");
    return prelude + (nl < 0 ? "" : out.slice(nl));
  }
  return prelude + out;
}
