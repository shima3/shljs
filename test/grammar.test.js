// Tests of the TextMate grammar for VS Code (editors/vscode, PLAN 5.9),
// with vscode-textmate. The grammar includes VS Code's JavaScript grammar
// (source.js), which is not on npm: the tests use a small one in its place,
// and VS Code's own too when it is installed in one of the usual places.

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import vsctm from "vscode-textmate";
import oniguruma from "vscode-oniguruma";

const require = createRequire(import.meta.url);
const grammarFile = fileURLToPath(new URL("../editors/vscode/syntaxes/shljs.tmLanguage.json", import.meta.url));
// The app folders of VS Code on macOS, Windows (shima3/shljs#9) and Linux.
const vscodeApps = [
  "/Applications/Visual Studio Code.app/Contents/Resources/app",
  process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Programs", "Microsoft VS Code", "resources", "app"),
  process.env.ProgramFiles && join(process.env.ProgramFiles, "Microsoft VS Code", "resources", "app"),
  "/usr/share/code/resources/app",
  "/opt/visual-studio-code/resources/app",
  "/snap/code/current/usr/share/code/resources/app",
];
const vscodeJs = vscodeApps
  .filter(Boolean)
  .map((app) => join(app, "extensions", "javascript", "syntaxes", "JavaScript.tmLanguage.json"))
  .find((f) => existsSync(f));

// A small JavaScript: comments, strings, template literals and blocks.
const smallJs = {
  scopeName: "source.js",
  patterns: [
    { match: "//.*$", name: "comment.line.double-slash.js" },
    { begin: "/\\*", end: "\\*/", name: "comment.block.js" },
    { begin: "'", end: "'", name: "string.quoted.single.js" },
    { begin: "\"", end: "\"", name: "string.quoted.double.js" },
    { begin: "`", end: "`", name: "string.template.js" },
    { begin: "\\{", end: "\\}", name: "meta.block.js", patterns: [{ include: "$self" }] },
    { match: "\\b(function|const|let|for|of|if)\\b", name: "storage.type.js" },
  ],
};

const wasm = readFileSync(require.resolve("vscode-oniguruma/release/onig.wasm")).buffer;
const onig = oniguruma.loadWASM(wasm).then(() => ({
  createOnigScanner: (patterns) => new oniguruma.OnigScanner(patterns),
  createOnigString: (s) => new oniguruma.OnigString(s),
}));

async function load(js) {
  const registry = new vsctm.Registry({
    onigLib: onig,
    loadGrammar: async (scope) => {
      if (scope === "source.shljs") return vsctm.parseRawGrammar(readFileSync(grammarFile, "utf8"), grammarFile);
      if (scope === "source.js") return js;
      return null;
    },
  });
  return registry.loadGrammar("source.shljs");
}

// The tokens of text: [text, scopes] for each.
function tokenize(grammar, text) {
  let stack = vsctm.INITIAL;
  const tokens = [];
  for (const line of text.split("\n")) {
    const r = grammar.tokenizeLine(line, stack);
    for (const t of r.tokens) tokens.push([line.slice(t.startIndex, t.endIndex), t.scopes]);
    stack = r.ruleStack;
  }
  return tokens;
}

// The scopes of the first token that is text (after the token after).
function scopes(tokens, text, after = null) {
  let k = after === null ? 0 : tokens.findIndex(([t]) => t === after) + 1;
  for (; k < tokens.length; k++) if (tokens[k][0] === text) return tokens[k][1];
  assert.fail(`no token ${JSON.stringify(text)} in ${JSON.stringify(tokens.map(([t]) => t))}`);
}

const has = (tokens, text, scope, after) => assert.ok(scopes(tokens, text, after).includes(scope), `${text}: ${scopes(tokens, text, after).join(" ")}`);
const inCommand = (tokens, text) => scopes(tokens, text).includes("meta.command-line.shljs");

function cases(name, js) {
  test(`grammar (${name}): function$ name (PLAN 5.20)`, async () => {
    const g = await load(js);
    const t = tokenize(g, "function$ up(args, input, output) {\n  $ ls\n}\nfunction$ = function$ in o;\n// function$ x\nconst s = 'function$ y';");
    has(t, "function$", "storage.type.function.shljs");
    has(t, "up", "entity.name.function.shljs");
    has(t, "ls", "entity.name.function.command.shljs");
    // A plain name, a comment and a string.
    assert.ok(!tokenize(g, 'import function$ from "./m.js";').some(([, s]) => s.includes("storage.type.function.shljs")));
    assert.ok(!tokenize(g, "function$ = function$ in o;").some(([, s]) => s.includes("storage.type.function.shljs")));
    assert.ok(!tokenize(g, "// function$ x").some(([, s]) => s.includes("storage.type.function.shljs")));
    assert.ok(!tokenize(g, "const s = 'function$ y';").some(([, s]) => s.includes("storage.type.function.shljs")));
    // An expression (PLAN 5.23).
    const e = tokenize(g, "const f = function$ down(a, i, o) {};");
    has(e, "function$", "storage.type.function.shljs");
    has(e, "down", "entity.name.function.shljs");
    // A command arrow function (PLAN 5.32), also at the start of a line,
    // where it is no command line; not $(x), $ (x), o.$ (x) or $$ (x).
    has(tokenize(g, "const up = $ (args, input, output) => {};"), "$", "storage.type.function.shljs");
    const lineStart = tokenize(g, "const up =\n  $ (args, input, output) => {\n  $ ls\n};");
    has(lineStart, "$", "storage.type.function.shljs");
    has(lineStart, "ls", "entity.name.function.command.shljs");
    assert.ok(!lineStart.some(([t, sc]) => t === "args" && sc.includes("meta.command-line.shljs")));
    for (const s of ['const v = $("#id");', "const v = $ (1);", "const v = o.$ (a) => 1;", "const v = $$ (a) => 1;"]) {
      assert.ok(!tokenize(g, s).some(([, sc]) => sc.includes("storage.type.function.shljs")), s);
    }
  });

  test(`grammar (${name}): a command line`, async () => {
    const g = await load(js);
    const t = tokenize(g, "$ ls -l ${dir} | wc -l > out.txt # note");
    has(t, "$", "keyword.other.command-line.shljs");
    has(t, "ls", "entity.name.function.command.shljs");
    has(t, "${", "punctuation.definition.template-expression.begin.shljs");
    has(t, "|", "keyword.operator.pipe.shljs");
    has(t, "wc", "entity.name.function.command.shljs");
    has(t, ">", "keyword.operator.redirect.shljs");
    has(t, "# note", "comment.line.number-sign.shljs");
    assert.ok(!scopes(t, " -l ", "ls").includes("entity.name.function.command.shljs"));
  });

  test(`grammar (${name}): the wildcards of glob (PLAN 5.29)`, async () => {
    const g = await load(js);
    const t = tokenize(g, "$ ls src/*.[ch] ?x [!a]* '*' [ -f x ]");
    has(t, "*", "keyword.operator.glob.shljs");
    has(t, "[ch]", "keyword.operator.glob.shljs");
    has(t, "?", "keyword.operator.glob.shljs");
    has(t, "[!a]", "keyword.operator.glob.shljs");
    assert.ok(!scopes(t, "*", "'").includes("keyword.operator.glob.shljs"));
    assert.ok(!scopes(t, " [ -f x ]").includes("keyword.operator.glob.shljs"));
    // \] does not close a class (S9's review, #81).
    assert.ok(!tokenize(g, "$ ls [a\\]").some(([text, s]) => text.startsWith("[") && s.includes("keyword.operator.glob.shljs")));
  });

  test(`grammar (${name}): a bare word joined with \${...} (PLAN 5.36)`, async () => {
    const g = await load(js);
    const t = tokenize(g, "$ ls ${d}/*.txt png:${tmp} --output=${f}");
    has(t, "*", "keyword.operator.glob.shljs");
    has(t, "${", "punctuation.definition.template-expression.begin.shljs", "png:");
    has(t, "${", "punctuation.definition.template-expression.begin.shljs", "--output=");
    // A joined first word is not the name of a command.
    const u = tokenize(g, "$ ${d}/bin/x y");
    assert.ok(!u.some(([, s]) => s.includes("entity.name.function.command.shljs")));
  });

  test(`grammar (${name}): in a block, built-ins, quotes and lists`, async () => {
    const g = await load(js);
    const t = tokenize(g, "function f() {\n  $ cd /tmp && echo 'a b' \"c\\\"d\" 2>&1 &\n}");
    has(t, "cd", "support.function.builtin.shljs");
    has(tokenize(g, "$ builtin cd x"), "builtin", "support.function.builtin.shljs");
    has(tokenize(g, "$ env -C sub ls"), "env", "support.function.builtin.shljs");
    has(t, "&&", "keyword.operator.list.shljs");
    has(t, "echo", "entity.name.function.command.shljs");
    has(t, "'", "string.quoted.single.shljs");
    has(t, "\\\"", "constant.character.escape.shljs");
    has(t, "2>&1", "keyword.operator.redirect.shljs");
    has(t, "&", "keyword.operator.background.shljs", "2>&1");
    assert.ok(!inCommand(t, "}"));
  });

  test(`grammar (${name}): a line that goes on, >$ and template literals`, async () => {
    const g = await load(js);
    const t = tokenize(g, "$ grep x \\\n  `${a}.txt` >$ lines\nconst n = 1;");
    has(t, "\\", "constant.character.escape.line-continuation.shljs");
    has(t, "`", "string.template.shljs");
    has(t, ">$", "keyword.operator.redirect.shljs");
    has(t, "lines", "variable.other.readwrite.shljs");
    assert.ok(inCommand(t, "lines"));
    assert.ok(!tokenize(g, "$ grep x \\\n  y\nconst n = 1;").some(([text, s]) => text.includes("const") && s.includes("meta.command-line.shljs")));
    // >$ [pattern] (PLAN 5.11).
    const p = tokenize(g, "$ grep -c x f >$ [n, , ...rest] && echo\nconst m = 1;");
    has(p, ">$", "keyword.operator.redirect.shljs");
    has(p, "n", "variable.other.readwrite.shljs");
    has(p, "rest", "variable.other.readwrite.shljs");
    has(p, "...", "keyword.operator.rest.shljs");
    has(p, "&&", "keyword.operator.list.shljs");
    assert.ok(inCommand(p, "rest"));
  });

  test(`grammar (${name}): NAME=value before a command (PLAN 5.12)`, async () => {
    const g = await load(js);
    const t = tokenize(g, "$ LANG=C B='x y' sort -r f | TZ=UTC date && make CC=gcc");
    has(t, "LANG", "variable.other.readwrite.shljs");
    has(t, "=", "keyword.operator.assignment.shljs");
    has(t, "B", "variable.other.readwrite.shljs");
    has(t, "'", "string.quoted.single.shljs");
    has(t, "sort", "entity.name.function.command.shljs");
    has(t, "TZ", "variable.other.readwrite.shljs");
    has(t, "date", "entity.name.function.command.shljs");
    has(t, "make", "entity.name.function.command.shljs");
    assert.ok(!scopes(t, " CC=gcc", "make").includes("variable.other.readwrite.shljs"));
    const u = tokenize(g, "$ A=${x} ${node} -e 1");
    has(u, "A", "variable.other.readwrite.shljs");
    has(u, "${", "punctuation.definition.template-expression.begin.shljs");
  });

  test(`grammar (${name}): the body of a control statement (PLAN 5.13)`, async () => {
    const g = await load(js);
    for (const src of ["if (c) $ rm -f x", "for (const f of fs) $ rm ${f}", "} else $ rm x", "do $ rm x", "if (c) $ ${f} x"]) {
      const t = tokenize(g, src);
      assert.ok(t.some(([text, s]) => text === "$" && s.includes("keyword.other.command-line.shljs")), src);
    }
    has(tokenize(g, "if (c) $ rm -f x"), "rm", "entity.name.function.command.shljs");
    has(tokenize(g, "if (c)\n  $ rm -f x"), "rm", "entity.name.function.command.shljs");
    for (const src of ["if (c) $ (1);", "if (c) $ = 1;", "while (a) $ in o;", "f(x) $.y;", "if (c) $ .ajax();"]) {
      const t = tokenize(g, src);
      assert.ok(t.every(([, s]) => !s.includes("meta.command-line.shljs")), src);
    }
  });

  test(`grammar (${name}): not command lines`, async () => {
    const g = await load(js);
    for (const src of ["const s = \"$ ls\";", "// $ ls", "/*\n$ ls\n*/", "const t = `\n$ ls\n`;", "$x = 1;"]) {
      const t = tokenize(g, src);
      assert.ok(t.every(([, s]) => !s.includes("meta.command-line.shljs")), src);
    }
  });
}

cases("a small JavaScript", smallJs);
if (vscodeJs) {
  cases("VS Code's JavaScript", vsctm.parseRawGrammar(readFileSync(vscodeJs, "utf8"), vscodeJs));
} else {
  test("grammar (VS Code's JavaScript)", { skip: "VS Code is not installed" }, () => {});
}
