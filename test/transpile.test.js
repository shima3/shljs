// Tests of the transpiler: which lines are command lines, and what they
// become. Run with `npm test` (node --test).

import { test } from "node:test";
import assert from "node:assert/strict";
import { SourceMap } from "node:module";
import { pathToFileURL } from "node:url";
import { transpile, TranspileError } from "../src/transpile.js";

const t = (src) => transpile(src, { file: "t.shljs", runtimeUrl: "rt" });
// The body without the prelude on the first line.
const body = (src) => t(src).replace(/^import .*?const __shljs_file = "t.shljs"; /, "");
const isCommand = (src, line) => body(src).split("\n")[line - 1].trimStart().startsWith("await __shljs.run(");
const fails = (src, re) => assert.throws(() => t(src), (e) => e instanceof TranspileError && re.test(e.message));

test("a command line at the top level, with words", () => {
  assert.equal(body("$ echo a 'b c' \"d\\\"e\" f\\ g"),
    'await __shljs.run(__shljs_file, 1, ["echo", "a", "b c", "d\\"e", "f g"], []);');
});

test("${...} and template literals", () => {
  assert.equal(body("$ echo ${x + 1} `a${y}b`"),
    'await __shljs.run(__shljs_file, 1, ["echo", __shljs.v((x + 1)), (`a${y}b`)], []);');
  assert.equal(body('$ echo ${ "}" }'), 'await __shljs.run(__shljs_file, 1, ["echo", __shljs.v(( "}" ))], []);');
  assert.equal(body("$ ${cmd} x"), 'await __shljs.run(__shljs_file, 1, [__shljs.v((cmd)), "x"], []);');
});

test("backslashes in double quotes, as in bash", () => {
  assert.equal(body('$ printf "%s\\n" "a\\$b" "c\\\\d"'),
    'await __shljs.run(__shljs_file, 1, ["printf", "%s\\\\n", "a$b", "c\\\\d"], []);');
});

test("quotes join into one word", () => {
  assert.equal(body("$ echo a'b'\"c\""), 'await __shljs.run(__shljs_file, 1, ["echo", "abc"], []);');
  assert.equal(body("$ echo ''"), 'await __shljs.run(__shljs_file, 1, ["echo", ""], []);');
});

test("indented, in blocks, after statements", () => {
  assert.ok(isCommand("if (a) {\n    $ ls\n}", 2));
  assert.ok(isCommand("for (const x of xs) {\n\t$ ls\n}", 2));
  assert.ok(isCommand("let a = 1;\n$ ls", 2));
  assert.ok(isCommand("let a = 1\n$ ls", 2));
  assert.ok(isCommand("f()\n$ ls", 2));
  assert.ok(isCommand("if (a) {\n} else {\n  $ ls\n}", 3));
  assert.ok(isCommand("switch (a) {\ncase 1:\n  $ ls\n}", 3));
  assert.ok(isCommand("x = { a: 1 }\n$ ls", 2));
  assert.ok(isCommand("$ ls\n$ pwd", 1));
  assert.ok(isCommand("$ ls\n$ pwd", 2));
  assert.ok(isCommand("do {\n  i++\n} while (i < 2)\n$ echo after", 4));
  assert.ok(isCommand("do {\n  $ ls\n} while (c)", 2));
  assert.ok(isCommand("try {\n  $ false\n} catch {\n  $ echo caught\n}", 4));
  assert.ok(isCommand("try {\n} catch (e) {\n  $ echo caught\n}", 3));
  assert.ok(isCommand("while (c) {\n}\n$ ls", 3));
  assert.ok(isCommand("do n++; while (n < 2)\n$ echo after", 2));
  assert.ok(isCommand("do do x(); while (a); while (b)\n$ ls", 2));
  assert.ok(isCommand("do while (a) b(); while (c)\n$ ls", 2));
  assert.ok(isCommand("t.do = 1;\nwhile (c) {\n}\n$ ls", 4));
  assert.ok(isCommand("x = o?.return\n$ ls", 2));
  assert.ok(isCommand("x = a.default ? 1 : 2\n$ ls", 2));
});

test("not command lines", () => {
  const same = (src) => assert.equal(body(src), src);
  same("const s = `\n$ ls\n`;");
  same("/*\n$ ls\n*/");
  // (Valid JavaScript: acorn reads every file since stage 5.)
  same("x = a +\n$ in ls");
  same("f(a,\n$ in ls)");
  same("x = {\n$ : ls\n}");
  same("class A {\n$ () {}\n}");
  same("x = `${\n$ in ls\n}`");
  same("$.ajax()");
  same("$(x)");
  same("x = $ + 1");
  same("f(); $ = 1");
  same("{ $ (x) }");
  same("{ $ in o }");
});

test("a control statement without braces (PLAN 5.13)", () => {
  const R = (n, w) => `{ await __shljs.run(__shljs_file, ${n}, ${w}, []); }`;
  assert.equal(body("if (a)\n  $ ls"), `if (a)\n  ${R(2, '["ls"]')}`);
  assert.equal(body("if (x) $ echo a"), `if (x) ${R(1, '["echo", "a"]')}`);
  assert.equal(body("for (;;) $ echo a"), `for (;;) ${R(1, '["echo", "a"]')}`);
  assert.equal(body("for (const f of fs) $ rm ${f}"), `for await (const f of __shljs.each(fs)) ${R(1, '["rm", __shljs.v((f))]')}`);
  assert.equal(body("for await (const f of fs) $ ${f}"), `for await (const f of fs) ${R(1, "[__shljs.v((f))]")}`);
  assert.equal(body("while (a)\n$ ls"), `while (a)\n${R(2, '["ls"]')}`);
  assert.equal(body("t.do = 1;\nwhile (false)\n$ echo x"), `t.do = 1;\nwhile (false)\n${R(3, '["echo", "x"]')}`);
  assert.equal(body("if (a) {} else\n$ ls"), `if (a) {} else\n${R(2, '["ls"]')}`);
  assert.equal(body("if (a) $ x\nelse if (b) $ y\nelse $ z"),
    `if (a) ${R(1, '["x"]')}\nelse if (b) ${R(2, '["y"]')}\nelse ${R(3, '["z"]')}`);
  assert.equal(body("if (a) if (b) $ x\nelse $ y"), `if (a) if (b) ${R(1, '["x"]')}\nelse ${R(2, '["y"]')}`);
  assert.equal(body("do $ git fetch\nwhile (r())"), `do ${R(1, '["git", "fetch"]')}\nwhile (r())`);
  assert.equal(body("do\n  $ a\nwhile (r());\n$ b"), `do\n  ${R(2, '["a"]')}\nwhile (r());\nawait __shljs.run(__shljs_file, 4, ["b"], []);`);
  // A continued line keeps the lines; the line after is not in the body.
  assert.equal(body("if (a)\n  $ ls \\\n  -l\n$ b"), `if (a)\n  ${R(2, '["ls", "-l"]')}\n\nawait __shljs.run(__shljs_file, 4, ["b"], []);`);
  // else on the same line is a word of the command.
  assert.equal(body("if (a) $ x else $ y"), `if (a) ${R(1, '["x", "else", "$", "y"]')}`);
  assert.equal(body("if (a) $ cd x"), `if (a) { await __shljs.run(__shljs_file, 1, [__shljs.builtin("cd"), "x"], []); }`);
  assert.equal(body("if (a) $ sleep 1 &"), `if (a) { __shljs.background(__shljs_file, 1, [[null, () => [["sleep", "1"], []]]], "sleep 1"); }`);
  assert.equal(body("if (a) $ a && b"), `if (a) { await __shljs.list(__shljs_file, 1, [[null, () => [["a"], []]], ["&&", () => [["b"], []]]]); }`);
  // >$ into a declared name; an undeclared one is an error.
  assert.equal(body("let n; if (a) $ c >$ [n]"),
    'let n; if (a) { await __shljs.capture(__shljs_file, 1, [[null, () => [["c"], [{ fd: 1, op: ">$" }]]]], { count: 1, assign: (__shljs_v) => { [n] = __shljs_v; } }); }');
  fails("if (a) $ c >$ [n]", /'>\$': n is not declared; in the body of a control statement without braces/);
  fails("if (a)\n  $ c >$ x", /'>\$': x is not declared/);
  fails("let n; if (a) $ c >$ [n, m]", /'>\$': m is not declared/);
  // JavaScript stays JavaScript.
  const same = (src) => assert.equal(body(src), src);
  same("let $; if (true) $ = 1;");
  same("if (true) $ (1);");
  same("if (c) $ .ajax();");
  same("while (a) $ in o;");
  same("if (c) $ `t`;");
  // Elsewhere, a command line begins its own line.
  fails("if (o) { do { $ echo in-do } while (false) }", /begins its own line/);
  fails("f(); $ ls -l", /begins its own line/);
  fails("x = 1; $ ${f}", /begins its own line/);
  fails("{ $ 'a' }", /begins its own line/);
  fails("do {} while (a) $ ls", /begins its own line/);
});

test("regular expressions and division", () => {
  assert.ok(isCommand("x = a / 2\n$ ls", 2));
  assert.ok(isCommand("x = /a\\/b/g\n$ ls", 2));
  assert.ok(isCommand("if (/{/.test(s)) {\n$ ls\n}", 2));
});

test("line numbers stay", () => {
  const src = "$ echo ${[\n1,\n2]} \\\n  x\nfoo()\n$ ls";
  const out = body(src).split("\n");
  assert.equal(out.length, src.split("\n").length);
  assert.equal(out[4], "foo()");
  assert.match(out[5], /run\(__shljs_file, 6,/);
});

test("a shebang line is replaced by the prelude", () => {
  const out = t("#!/usr/bin/env shljs\n$ ls");
  assert.equal(out.split("\n").length, 2);
  assert.match(out.split("\n")[0], /^import \* as __shljs/);
});

test("comments in a command line", () => {
  assert.equal(body("$ echo a # b"), 'await __shljs.run(__shljs_file, 1, ["echo", "a"], []);');
  assert.equal(body("$ echo a#b"), 'await __shljs.run(__shljs_file, 1, ["echo", "a#b"], []);');
});

test("what stage 4 does not support", () => {
  fails("$ (ls)", /'\(' in a command line is not supported/);
  fails("$ cat << EOF", /here document/);
  fails("$ ls >& x", /only 2>&1/);
  // A bare word joined with ${...} is one word (PLAN 5.36).
  assert.equal(body("$ echo a${x}"), 'await __shljs.run(__shljs_file, 1, ["echo", __shljs.joined(__shljs_file, 1, ["a", __shljs.v((x))], "a${x}")], []);');
  assert.equal(body("$ echo ${x}b`c`'*'"), 'await __shljs.run(__shljs_file, 1, ["echo", __shljs.joined(__shljs_file, 1, [__shljs.v((x)), "b", __shljs.v((`c`)), "*"], "${x}b`c`\'*\'")], []);');
  assert.equal(body("$ ${d}/bin/x"), 'await __shljs.run(__shljs_file, 1, [__shljs.v(__shljs.joined(__shljs_file, 1, [__shljs.v((d)), "/bin/x"], "${d}/bin/x"))], []);');
  fails("$ ls ${d}/*.txt", /\$\{d\}\/\*\.txt is a pattern, but no glob is in scope[^]*put its wildcards in quotes/);
  fails("$ echo 'a", /unterminated/);
  fails("$ echo ${}", /empty/);
});

test("redirections", () => {
  assert.equal(body("$ cat < in.txt > out.txt 2>> err.txt"),
    'await __shljs.run(__shljs_file, 1, ["cat"], [{ fd: 0, op: "<", target: "in.txt" }, { fd: 1, op: ">", target: "out.txt" }, { fd: 2, op: ">>", target: "err.txt" }]);');
  assert.equal(body("$ cat <${xs} >`${d}/o` 2>&1"),
    'await __shljs.run(__shljs_file, 1, ["cat"], [{ fd: 0, op: "<", target: __shljs.v((xs)) }, { fd: 1, op: ">", target: (`${d}/o`) }, { fd: 2, op: ">&", target: 1 }]);');
  assert.equal(body("$ cat <$ xs"), 'await __shljs.run(__shljs_file, 1, ["cat"], [{ fd: 0, op: "<$", target: __shljs.v(xs) }]);');
  assert.equal(body("$ echo a>b"), 'await __shljs.run(__shljs_file, 1, ["echo", "a"], [{ fd: 1, op: ">", target: "b" }]);');
  // Only a bare 2 names the standard error: '2'>b and 12>c are words.
  assert.equal(body("$ echo '2'>b"), 'await __shljs.run(__shljs_file, 1, ["echo", "2"], [{ fd: 1, op: ">", target: "b" }]);');
  assert.equal(body("$ echo 12>c"), 'await __shljs.run(__shljs_file, 1, ["echo", "12"], [{ fd: 1, op: ">", target: "c" }]);');
});

test("redirection errors", () => {
  fails("$ ls >$HOME", /put a blank between '>\$' and the name/);
  fails("$ ls >$ 1x", /needs the name of a variable/);
  fails("$ ls >", /needs a file/);
  fails("$ ls > > x", /needs a file/);
  fails("$ ls > a > b", /more than one redirection of the output/);
  fails("$ ls < a <$ b", /more than one redirection of the input/);
  fails("$ ls 2>$ e", /'2>\$' is not supported/);
});

test(">$ declares the variable or assigns to a visible one", () => {
  const line = (src, n) => body(src).split("\n")[n - 1].trim();
  assert.equal(line("$ ls >$ xs", 1), 'let xs; await __shljs.capture(__shljs_file, 1, [[null, () => [["ls"], [{ fd: 1, op: ">$" }]]]], { set: (__shljs_s) => { xs = __shljs_s; } });');
  assert.match(line("let xs;\n$ ls >$ xs", 2), /^await __shljs\.capture/);
  assert.match(line("let xs;\nif (a) {\n  $ ls >$ xs\n}", 3), /^await __shljs\.capture/);
  // A later declaration in an outer block is visible too, as in JavaScript.
  assert.match(line("if (a) {\n  $ ls >$ xs\n}\nlet xs;", 2), /^await /);
  assert.match(line("function f(xs) {\n  $ ls >$ xs\n}", 2), /^await /);
  assert.match(line("async function f() {\n  $ ls >$ xs\n}\nvar xs;", 2), /^await /);
  assert.match(line("{\n  var xs;\n}\n$ ls >$ xs", 4), /^await /);
  assert.match(line("for (let xs of a) {\n  $ ls >$ xs\n}", 2), /^await /);
  assert.match(line("const {a: [xs]} = o;\n{\n  let ys;\n}\n$ ls >$ ys", 5), /^let ys; await /);
  assert.match(line("try {\n} catch (xs) {\n  $ ls >$ xs\n}", 3), /^await /);
  // The first >$ of a scope declares the name; the later ones assign.
  assert.match(line("$ ls >$ xs\n$ pwd >$ xs", 1), /^let xs; await /);
  assert.match(line("$ ls >$ xs\n$ pwd >$ xs", 2), /^await /);
  assert.match(line("$ ls >$ xs\n{\n  $ pwd >$ xs\n}", 3), /^await /);
  // In a switch, the name is declared for the whole switch, in a block around
  // it (the user's choice on 2026-12-02, shima3/shljs#2, with the block, as
  // a let cannot stand before the first case), since a case may be entered
  // without another.
  const sw = "$ echo >$ ys\nswitch (a) {\ncase 1:\n  $ ls >$ xs\n  break\ncase 2:\n  $ pwd >$ xs\n}";
  assert.equal(line(sw, 2), "{ let xs; switch (a) {");
  assert.equal(line(sw, 8), "} }");
  assert.match(line(sw, 4), /^await /);
  assert.match(line(sw, 7), /^await /);
  assert.equal(line("lbl: switch (a) {\ncase 1:\n  $ ls >$ xs\n  $ ls >$ ys\n}", 1), "lbl: { let xs, ys; switch (a) {");
  assert.match(line("switch (a) {\ncase 1: {\n  $ ls >$ xs\n}\n}", 3), /^let xs; await /);
  assert.match(line("{\n  $ ls >$ xs\n}\n$ pwd >$ xs", 4), /^let xs; await /);
  fails("const xs = 1;\n$ ls >$ xs", /xs is a constant/);
  fails("import xs from 'y';\n$ ls >$ xs", /binding of an import/);
});

test("a JavaScript syntax error with >$ is reported with its line", () => {
  fails("$ ls >$ xs\nlet = = 1;", /^t\.shljs:2: /);
});

test("pipelines", () => {
  assert.equal(body("$ ls -l | ${f} a ${x} | wc > out"),
    'await __shljs.run(__shljs_file, 1, ["ls", "-l"], [], [[[__shljs.v((f)), "a", __shljs.v((x))], []], [["wc"], [{ fd: 1, op: ">", target: "out" }]]]);');
  assert.equal(body("$ a 2>&1 | b"), 'await __shljs.run(__shljs_file, 1, ["a"], [{ fd: 2, op: ">&", target: 1 }], [[["b"], []]]);');
  assert.equal(body("$ a | b >$ xs"), 'let xs; await __shljs.capture(__shljs_file, 1, [[null, () => [["a"], [], [[["b"], [{ fd: 1, op: ">$" }]]]]]], { set: (__shljs_s) => { xs = __shljs_s; } });');
  fails("$ a |", /missing after '\|'/);
  fails("$ | a", /missing before '\|'/);
  fails("$ a > x | b", /only the last command of a pipeline can redirect its output/);
  fails("$ a >$ x | b", /only the last command/);
  fails("$ a | b < x", /only the first command of a pipeline can redirect its input/);
  fails("$ a >| b", /needs a file/);
});

test("command functions", () => {
  const out = t("function$ up(args, input, out) {\n  out.put(1)\n}\n$ ${up}");
  const lines = out.split("\n");
  assert.match(lines[0], /const __shljs_file = "t\.shljs"; __shljs\.command\(up\); async function up\(args, input, out\) \{$/);
  assert.equal(lines.length, 4);
  // In a block or a function, the mark goes at its head, where the function
  // is hoisted to.
  assert.equal(body("{\n  function$ f(a, i, o) {}\n}"), "{ __shljs.command(f);\n  async function f(a, i, o) {}\n}");
  assert.equal(body("async function g() {\n  function$ f(a, i, o) {}\n}"),
    "async function g() { __shljs.command(f);\n  async function f(a, i, o) {}\n}");
  // `command` is still a name elsewhere.
  assert.equal(body("const command = 1;\nf(command)"), "const command = 1;\nf(command)");
  // function$ is a name, unless a name follows on the same line (PLAN 5.20).
  assert.equal(body("let function$ = 1;\nfunction$ = function$ * 2;\nif (function$ in o) f(function$);\n"), "let function$ = 1;\nfunction$ = function$ * 2;\nif (function$ in o) f(function$);\n");
  assert.equal(body('import function$ from "./m.js";\n'), 'import function$ from "./m.js";\n');
  fails("async function$ f(a, i, o) {}", /^t\.shljs:1: a function\$ is async already/);
  fails("function$\nf(a, i, o) {}", /^t\.shljs:1: write the name of a function\$ on its line/);
  fails("command function f(a, i, o) {}", /^t\.shljs:1: command function is now written function\$/);
  fails("function $ f(a, i, o) {}", /^t\.shljs:1: write function\$ without a blank/);
  assert.deepEqual(warnings("function $(sel) {}\n"), ["t.shljs:1: function $(...) defines a plain function named $; a command function is written function$ name(args, input, output) { ... }"]);
  fails("if (x) function$ f(a, i, o) {}", /^t\.shljs:1: a function\$ after if .* needs a block/);
  fails("switch (a) {\ncase 1:\n  function$ f(a, i, o) {}\n}", /^t\.shljs:3: .*switch/);
});

test("lists of pipelines", () => {
  assert.equal(body("$ a && b || c ${x}"),
    'await __shljs.list(__shljs_file, 1, [[null, () => [["a"], []]], ["&&", () => [["b"], []]], ["||", () => [["c", __shljs.v((x))], []]]]);');
  assert.equal(body("$ a; b;"), 'await __shljs.list(__shljs_file, 1, [[null, () => [["a"], []]], [";", () => [["b"], []]]]);');
  assert.equal(body("$ a | b && c &"),
    '__shljs.background(__shljs_file, 1, [[null, () => [["a"], [], [[["b"], []]]]], ["&&", () => [["c"], []]]], "a | b && c");');
  assert.equal(body("$ a & # c"), '__shljs.background(__shljs_file, 1, [[null, () => [["a"], []]]], "a");');
  assert.equal(body("$ echo a&&b"), 'await __shljs.list(__shljs_file, 1, [[null, () => [["echo", "a"], []]], ["&&", () => [["b"], []]]]);');
  assert.equal(body("$ a 2>&1 && b"), 'await __shljs.list(__shljs_file, 1, [[null, () => [["a"], [{ fd: 2, op: ">&", target: 1 }]]], ["&&", () => [["b"], []]]]);');
  assert.equal(body("$ echo 'a;b' \\&"), 'await __shljs.run(__shljs_file, 1, ["echo", "a;b", "&"], []);');
  // `2>&1` followed at once by ; | && (shima3/shljs#4).
  assert.equal(body("$ a 2>&1;b"), 'await __shljs.list(__shljs_file, 1, [[null, () => [["a"], [{ fd: 2, op: ">&", target: 1 }]]], [";", () => [["b"], []]]]);');
  assert.equal(body("$ a 2>&1|b"), 'await __shljs.run(__shljs_file, 1, ["a"], [{ fd: 2, op: ">&", target: 1 }], [[["b"], []]]);');
  assert.equal(body("$ a 2>&1&&b"), 'await __shljs.list(__shljs_file, 1, [[null, () => [["a"], [{ fd: 2, op: ">&", target: 1 }]]], ["&&", () => [["b"], []]]]);');
  fails("$ a 2>&12", /only 2>&1/);
  fails("$ a & b", /'&' can stand only at the end/);
  fails("$ a &&", /missing after '&&'/);
  fails("$ && a", /missing before '&&'/);
  fails("$ a ||| b", /missing before '\|'/);
  fails("$ ;", /missing before ';'/);
  fails("$ a | && b", /missing after '\|'/);
  fails("$ a > && b", /needs a file/);
  // A line with >$ waits, unless it ends in & (PLAN 5.11).
  assert.equal(body("$ a && b >$ x"),
    'let x; await __shljs.capture(__shljs_file, 1, [[null, () => [["a"], []]], ["&&", () => [["b"], [{ fd: 1, op: ">$" }]]]], { set: (__shljs_s) => { x = __shljs_s; } });');
  assert.equal(body("$ a >$ x &"), 'let x; __shljs.background(__shljs_file, 1, [[null, () => [["a"], [{ fd: 1, op: ">$" }]]]], "a >$ x", (__shljs_s) => { x = __shljs_s; });');
  assert.equal(body("$ a >$ x;b"), 'let x; await __shljs.capture(__shljs_file, 1, [[null, () => [["a"], [{ fd: 1, op: ">$" }]]], [";", () => [["b"], []]]], { set: (__shljs_s) => { x = __shljs_s; } });');
  fails("$ a >$ x; b >$ y", /only one '>\$'/);
});

test(">$ [pattern] (PLAN 5.11)", () => {
  const capture = (target, count, line = 1) => `await __shljs.capture(__shljs_file, ${line}, [[null, () => [["a"], [{ fd: 1, op: ">$" }]]]], { count: ${count}, assign: (__shljs_v) => { ${target} = __shljs_v; } });`;
  assert.equal(body("$ a >$ [n]"), `let n; ${capture("[n]", 1)}`);
  assert.equal(body("$ a >$ [x, , y, ...r]"), `let x, y, r; ${capture("[x, , y, ...r]", "Infinity")}`);
  assert.equal(body("$ a >$ [x, ...]"), `let x; ${capture("[x, ...[]]", "Infinity")}`);
  assert.equal(body("$ a >$ [...]"), capture("[...[]]", "Infinity"));
  assert.equal(body("$ a >$ [ x , ]"), `let x; ${capture("[x]", 1)}`);
  assert.equal(body("$ a >$ [x, ,]"), `let x; ${capture("[x, ,]", 2)}`);
  assert.equal(body("$ a >$ [, x]"), `let x; ${capture("[, x]", 2)}`);
  assert.equal(body("let x;\n$ a >$ [x, y]").split("\n")[1], `let y; ${capture("[x, y]", 2, 2)}`);
  fails("$ a >$ []", /write at least one name/);
  fails("$ a >$ [o.x]", /only names/);
  fails("$ a >$ [n = 0]", /only names/);
  fails("$ a >$ [a, [b]]", /a pattern in a pattern/);
  fails("$ a >$ [a, ...[]]", /a pattern in a pattern/);
  fails("$ a >$ [...r, b]", /'\.\.\.' must be last/);
  fails("$ a >$ [a, a]", /a is in it twice/);
  fails("$ a >$ [a", /'\]' is missing/);
  fails("$ a >$ [a]b", /must follow '\]'/);
  fails("$ a >$ [a] &", /cannot be in a line with '&'/);
  fails("$ a >$ [a]; b >$ c", /only one '>\$'/);
  fails("const a = 1;\n$ b >$ [a]", /a is a constant/);
});

test("built-in commands", () => {
  assert.equal(body("$ cd ${d} && ls"),
    'await __shljs.list(__shljs_file, 1, [[null, () => [[__shljs.builtin("cd"), __shljs.v((d))], []]], ["&&", () => [["ls"], []]]]);');
  assert.equal(body("$ export A=${x} B=1 C=`t${y}`"),
    'await __shljs.run(__shljs_file, 1, [__shljs.builtin("export"), __shljs.assign("A", __shljs.v((x))), "B=1", __shljs.assign("C", (`t${y}`))], []);');
  assert.equal(body("$ wait"), 'await __shljs.run(__shljs_file, 1, [__shljs.builtin("wait")], []);');
  assert.equal(body("$ exit 3"), 'await __shljs.run(__shljs_file, 1, [__shljs.builtin("exit"), "3"], []);');
  // A command named by ${...} is not a built-in one.
  assert.equal(body('$ ${"cd"} x'), 'await __shljs.run(__shljs_file, 1, [__shljs.v(("cd")), "x"], []);');
  assert.equal(body("$ echo A=${x}"), 'await __shljs.run(__shljs_file, 1, ["echo", __shljs.joined(__shljs_file, 1, ["A=", __shljs.v((x))], "A=${x}")], []);');
  assert.equal(body("$ export A=${x}b"), 'await __shljs.run(__shljs_file, 1, [__shljs.builtin("export"), __shljs.assign("A", __shljs.joined(__shljs_file, 1, [__shljs.v((x)), "b"], "A=${x}b"))], []);');
  // cd changes the working directory of its stage there (PLAN 5.21).
  assert.equal(body("$ cd x | cat"), 'await __shljs.run(__shljs_file, 1, [__shljs.builtin("cd"), "x"], [], [[["cat"], []]]);');
  assert.equal(body("$ cd x &"), '__shljs.background(__shljs_file, 1, [[null, () => [[__shljs.builtin("cd"), "x"], []]]], "cd x");');
  fails("$ export A=1 | cat", /export cannot be in a pipeline/);
  fails("$ exit > y", /exit cannot take redirections/);
  fails("$ wait &", /wait cannot run in the background/);
});

test("NAME=value before a command (PLAN 5.12)", () => {
  assert.equal(body("$ A=1 B='x y' C=${n} D=`d${n}` E= sort f | X=2 wc -l > o"),
    'await __shljs.run(__shljs_file, 1, ["sort", "f"], [{ op: "env", name: "A", target: "1" }, { op: "env", name: "B", target: "x y" }, { op: "env", name: "C", target: __shljs.v((n)) }, { op: "env", name: "D", target: (`d${n}`) }, { op: "env", name: "E", target: "" }], [[["wc", "-l"], [{ op: "env", name: "X", target: "2" }, { fd: 1, op: ">", target: "o" }]]]);');
  // After the command, or with the name quoted, it is a word.
  assert.equal(body("$ make CC=gcc"), 'await __shljs.run(__shljs_file, 1, ["make", "CC=gcc"], []);');
  assert.equal(body('$ "A"=1 cmd'), 'await __shljs.run(__shljs_file, 1, [__shljs.v("A=1"), "cmd"], []);');
  assert.equal(body("$ A\\=1 cmd"), 'await __shljs.run(__shljs_file, 1, [__shljs.v("A=1"), "cmd"], []);');
  fails("$ A=1", /NAME=value needs a command after it/);
  fails("$ ls | A=1", /NAME=value needs a command after it/);
  fails("$ A=1 && ls", /NAME=value needs a command after it/);
  fails("$ A=1 cd x", /cd cannot take NAME=value before it/);
  assert.equal(body("$ A=${x}b cmd"), 'await __shljs.run(__shljs_file, 1, ["cmd"], [{ op: "env", name: "A", target: __shljs.joined(__shljs_file, 1, [__shljs.v((x)), "b"], "A=${x}b") }]);');
  assert.equal(body("$ A=a${x} cmd"), 'await __shljs.run(__shljs_file, 1, ["cmd"], [{ op: "env", name: "A", target: __shljs.joined(__shljs_file, 1, ["a", __shljs.v((x))], "a${x}") }]);');
});

// Stage 5: async and await (PLAN 3.11, 5.5).
const warnings = (src) => {
  const out = [];
  transpile(src, { file: "t.shljs", runtimeUrl: "rt", warn: (m) => out.push(m) });
  return out;
};
const R = (line) => `await __shljs.run(__shljs_file, ${line}, ["ls"], []);`;

test("functions with command lines become async, and their calls await", () => {
  assert.equal(body("function f() {\n$ ls\n}\nfunction g() { f(); }\ng();"),
    `async function f() {\n${R(2)}\n}\nasync function g() { await f(); }\nawait g();`);
  // Declared later, and through a chain.
  assert.equal(body("function a() { b(); }\nfunction b() {\n$ ls\n}"),
    `async function a() { await b(); }\nasync function b() {\n${R(3)}\n}`);
  assert.equal(body("const f = () => {\n$ ls\n};\nconst g = function () { return f(); };"),
    `const f = async () => {\n${R(2)}\n};\nconst g = async function () { return await f(); };`);
  assert.equal(body("class C {\n  static [k]() {\n$ ls\n  }\n  m() { this.n(); }\n}"),
    `class C {\n  static async [k]() {\n${R(3)}\n  }\n  m() { this.n(); }\n}`);
  assert.equal(body("o = { m() {\n$ ls\n} };"), `o = { async m() {\n${R(2)}\n} };`);
  // An immediately called function.
  assert.equal(body("(() => {\n$ ls\n})();"), `await (async () => {\n${R(2)}\n})();`);
});

test("where await goes and where it does not", () => {
  // A function written async gets await too; f().then and awaited calls do not.
  assert.equal(body("async function f() {}\nx = f();\nf().then(g);\nawait f();\ny = f() ** 2;"),
    "async function f() {}\nx = await f();\nf().then(g);\nawait f();\ny = (await f()) ** 2;");
  // A property of the value (shima3/shljs#5): in parentheses, after `;`
  // where the statement begins.
  assert.equal(body("async function f() {}\nx = 1\nf().length\ny = f()[0] + -f().n + f()?.n;"),
    "async function f() {}\nx = 1\n;(await f()).length\ny = (await f())[0] + -(await f()).n + (await f())?.n;");
  // A parameter that shadows the name.
  assert.equal(body("function f() {\n$ ls\n}\nfunction g(f) { f(); }"), `async function f() {\n${R(2)}\n}\nfunction g(f) { f(); }`);
  // Plain functions stay as they are.
  assert.equal(body("function f() { return 1; }\nx = f();"), "function f() { return 1; }\nx = f();");
});

test("for of in a command function becomes for await", () => {
  assert.equal(body("function$ c(a, input, out) {\n  for (const x of input) out.put(x);\n  [1].map((y) => { for (const z of y) z; });\n}"),
    "__shljs.command(c); async function c(a, input, out) {\n  for await (const x of input) out.put(x);\n  [1].map((y) => { for (const z of y) z; });\n}");
});

test("command lines where a function cannot be async", () => {
  fails("class C {\n  constructor() {\n$ ls\n  }\n}", /t.shljs:3: a command line cannot be in a constructor/);
  fails("class C {\n  get x() {\n$ ls\n  }\n}", /cannot be in a getter/);
  fails("function* g() {\n$ ls\n}", /cannot be in a generator/);
  // The scanner does not take `static {` for a block: a syntax error.
  fails("class C {\n  static {\n$ ls\n  }\n}", /t.shljs:3: Unexpected token/);
});

test("a function written async, called at once, whose value goes in a variable is not waited for (PLAN 5.47)", () => {
  const src = [
    "const a = (async () => {", "$ echo a", "})();",
    "let b;", "b = (async () => {", "$ echo b", "})();",
    "var e = (async function () {", "$ echo e", "})();",
    "const c = (() => {", "$ echo c", "})();",
    "(async () => {", "$ echo d", "})();",
    "b += (async () => {", "$ echo f", "})();",
  ].join("\n");
  assert.deepEqual(warnings(src), []);
  const out = body(src);
  assert.match(out, /^const a = \(async \(\) => \{/);
  assert.match(out, /\nb = \(async \(\) => \{/);
  assert.match(out, /\nvar e = \(async function \(\) \{/);
  // Made async by ShlJS, a statement alone, or another operator: waited.
  assert.match(out, /\nconst c = await \(async \(\) => \{/);
  assert.match(out, /\nawait \(async \(\) => \{\n.*"echo", "d"/);
  assert.match(out, /\nb \+= await \(async \(\) => \{/);
});

test("for ... of at the top level and in async functions becomes for await with each (PLAN 5.50)", () => {
  const out = body([
    "async function g() { return [1]; }",
    "for (const x of g()) a(x);",
    "async function h(y) {", "  for (const v of y) a(v);", "}",
    "function k(y) {", "  for (const z of y) a(z);", "}",
    "function$ c(args, input, output) {", "  for (const l of input) output.put(l);", "}",
    "for await (const w of q) a(w);",
  ].join("\n"));
  assert.match(out, /\nfor await \(const x of __shljs\.each\(await g\(\)\)\) a\(x\);/);
  assert.match(out, /\n  for await \(const v of __shljs\.each\(y\)\) a\(v\);/);
  // Not written async, a command function, and a for await: as they were.
  assert.match(out, /\n  for \(const z of y\) a\(z\);/);
  assert.match(out, /\n  for await \(const l of input\) output\.put\(l\);/);
  assert.match(out, /\nfor await \(const w of q\) a\(w\);/);
});

test("a function where no await goes stays as it is (PLAN 5.36)", () => {
  // A call whose promise is used: no await, so the caller is not async,
  // and createServer is given no async function to warn about.
  const src = "function h(r) {\n$ ls\n}\ncreateServer((req, res) => { h(req).catch(() => {}); });\nfunction g() {\n  return h(1).then(() => 1);\n}\nfunction k() {\n  h(1).finally(() => {});\n  h(2);\n}";
  assert.deepEqual(warnings(src), []);
  const out = body(src);
  assert.match(out, /^async function h\(r\)/);
  assert.match(out, /createServer\(\(req, res\) => \{ h\(req\)\.catch/);
  assert.match(out, /\nfunction g\(\)/);
  assert.match(out, /\nasync function k\(\) \{\n  h\(1\)\.finally\(\(\) => \{\}\);\n  await h\(2\);/);
  // Lines that end in `&` are not waited for: no async, and its calls get
  // no await; an await written in it still makes the function async.
  const bg = body("function a() {\n$ sleep 1 &\n}\nfunction b() {\n  a();\n}\nfunction d() {\n$ sleep ${await x} &\n}");
  assert.match(bg, /^function a\(\)/);
  assert.match(bg, /\nfunction b\(\) \{\n  a\(\);/);
  assert.match(bg, /\nasync function d\(\)/);
  // A getter may start a command with `&`, also one with the word await
  // outside ${...} (S9's review, #108).
  assert.match(body("class C {\n  get x() {\n$ sleep 1 &\n  }\n}"), /get x\(\) \{\n__shljs\.background/);
  assert.match(body("class C {\n  get x() {\n$ echo await 'await' &\n  }\n}"), /get x\(\) \{\n__shljs\.background/);
  assert.match(body("function d() {\n$ echo `${await x}` &\n}"), /^async function d\(\)/);
});

test("warnings about async functions", () => {
  assert.deepEqual(warnings("[1].forEach((y) => {\n$ ls\n});"),
    ["t.shljs:1: this function becomes async (it runs commands), and the function it is given to may not wait for it; use for ... of instead of forEach, or await what it returns"]);
  assert.deepEqual(warnings("function f() {\n$ ls\n}\nsetTimeout(f, 1);"),
    ["t.shljs:4: f becomes async (it runs commands), and the function it is given to may not wait for it; use for ... of instead of forEach, or await what it returns"]);
  assert.deepEqual(warnings("function f() {\n$ ls\n}\nfunction g(a = f()) {}"),
    ["t.shljs:4: f is async, but a parameter cannot wait for it; it gives a promise"]);
  assert.deepEqual(warnings("function f() {\n$ ls\n}\nclass C {\n  get x() { return f(); }\n}"),
    ["t.shljs:5: f is async, but a getter cannot wait for it; it gives a promise"]);
  // Methods made async, and functions used as values (shima3/shljs#5).
  const M = (n, line) => `t.shljs:${line}: the method ${n} becomes async (it runs commands): calls of it as a method (obj.m()) get no await, so write await where it is called`;
  assert.deepEqual(warnings("class C {\n  m() {\n$ ls\n  }\n}\no = { k() {\n$ ls\n} };"), [M("m", 2), M("k", 6)]);
  const V = (line) => `t.shljs:${line}: f becomes async (it runs commands), and is used here as a value: where it is called by another name, write await`;
  assert.deepEqual(warnings("function f() {\n$ ls\n}\nvar v = f;\nlet r;\nr = f;\nx = [f];"), [V(4), V(6), V(7)]);
  // Not values: export, typeof, a key, a declaration.
  assert.deepEqual(warnings("function f() {\n$ ls\n}\nexport { f };\ntypeof f;\no = { f: 1 };\nconst { f: g } = o;"), []);
  // A command function given as ${...} is not a function call.
  assert.deepEqual(warnings("function$ c() {}\n$ ls | ${c}"), []);
});

test("alias: NAME=${...}, and a quoted first word is a value (PLAN 5.18)", () => {
  assert.equal(body("$ alias ll=${f} l.s=${[\"ls\"]} x='a b'"),
    'await __shljs.run(__shljs_file, 1, [__shljs.builtin("alias"), __shljs.assign("ll", __shljs.v((f))), __shljs.assign("l.s", __shljs.v(([\"ls\"]))), "x=a b"], []);');
  assert.equal(body("$ 'll' a | \"ls\" b | l\\l"),
    'await __shljs.run(__shljs_file, 1, [__shljs.v("ll"), "a"], [], [[[__shljs.v("ls"), "b"], []], [[__shljs.v("ll")], []]]);');
  // alias that shows, and jobs, can be in a pipeline and take redirections
  // (PLAN 5.21); alias that defines cannot.
  assert.equal(body("$ alias | sort"), 'await __shljs.run(__shljs_file, 1, [__shljs.builtin("alias")], [], [[["sort"], []]]);');
  assert.equal(body("$ alias ll > out"), 'await __shljs.run(__shljs_file, 1, [__shljs.builtin("alias"), "ll"], [{ fd: 1, op: ">", target: "out" }]);');
  assert.equal(body("$ jobs | cat"), 'await __shljs.run(__shljs_file, 1, [__shljs.builtin("jobs")], [], [[["cat"], []]]);');
  fails("$ alias ll='ls -l' | cat", /alias that defines cannot be in a pipeline/);
  fails("$ alias ll=${f} > out", /alias that defines cannot take redirections/);
  fails("$ alias -f ll | cat", /alias that defines cannot be in a pipeline/);
  fails("$ unalias ll | cat", /built-in command unalias cannot be in a pipeline/);
  fails("$ alias &", /alias cannot run in the background/);
  assert.equal(body("$ alias -f ll up"),
    'await __shljs.run(__shljs_file, 1, [__shljs.builtin("alias"), __shljs.assign("ll", __shljs.v((ll)), true), __shljs.assign("up", __shljs.v((up)), true)], []);');
  fails("$ alias -f", /alias -f needs the names/);
  fails("$ alias -f 'x'", /x is not one/);
  fails("$ alias -f l.s", /l\.s is not one/);
  fails("$ alias -f ${x}", /a \$\{\.\.\.\} or a template literal is not one/);
  // Not a name: the built-in gets the joined word, and says so when it runs.
  assert.equal(body("$ export a.b=${x}"), 'await __shljs.run(__shljs_file, 1, [__shljs.builtin("export"), __shljs.joined(__shljs_file, 1, ["a.b=", __shljs.v((x))], "a.b=${x}")], []);');
});

test("the rc file: import declarations and import() (PLAN 5.20)", () => {
  const dir = process.platform === "win32" ? "C:\\cfg\\shljs" : "/cfg/shljs";
  const url = (name) => JSON.stringify(new URL(name, pathToFileURL(`${dir}/`)).href);
  const src = [
    "use(a);",
    'import "side";',
    'import d, { a as b, "c-d" as cd } from "./lib.js";',
    'import * as ns from "m";',
    'import { readFileSync } from "node:fs";',
    'import { join } from "path";',
    'import { v } from "shljs";',
    'import e, * as ns2 from "../up.js";',
    'import j from "./a.json" with { type: "json" };',
    'const m = await import("./dyn.js");',
    "$ echo ${await import(\"./kept.js\")}",
    "",
  ].join("\n");
  const { code } = transpile(src, { file: "rc", repl: true, known: new Set(), rcDir: dir });
  assert.equal(code, [
    `await import("shljs-rc:side"); const { default: d, a: b, "c-d": cd } = await import(${url("lib.js")}); const ns = await import("shljs-rc:m"); const { readFileSync: readFileSync } = await import("node:fs"); const { join: join } = await import("path"); const { v: v } = await import("shljs"); const ns2 = await import(${url("../up.js")}), e = ns2.default; const { default: j } = await import(${url("a.json")}, { with: { type: "json" } }); use(a);`,
    "", "", "", "", "", "", "", "",
    `const m = await import(${url("dyn.js")});`,
    'await __shljs.run(__shljs_file, 11, ["echo", __shljs.v((await import("./kept.js")))], []);',
    "",
  ].join("\n"));
  // Not the rc file: an input cannot have them (PLAN 5.30).
  assert.throws(() => transpile('1;\nimport "m";\n', { file: "repl", repl: true, known: new Set() }), /^TranspileError: repl:2: an input of the interactive mode cannot have import declarations/);
});

test("a command function overrides a built-in; builtin (PLAN 5.21)", () => {
  // A function$ of the name in scope comes first; in its own body, the name
  // is the built-in.
  assert.equal(body("function$ cd(args, input, output) {\n  $ cd ${args}\n}\n$ cd x | cat"), [
    "__shljs.command(cd); async function cd(args, input, output) {",
    '  await __shljs.run(__shljs_file, 2, [__shljs.builtin("cd"), __shljs.v((args))], []);',
    "}",
    'await __shljs.run(__shljs_file, 4, [__shljs.named("cd", cd), "x"], [], [[["cat"], []]]);',
  ].join("\n"));
  // builtin is the built-in; a quoted name is the external command (PLAN
  // 5.22).
  assert.equal(body("function$ cd(a, i, o) {}\n$ builtin cd x\n$ 'cd' y").split("\n").slice(1).join("\n"), [
    'await __shljs.run(__shljs_file, 2, [__shljs.builtin("cd"), "x"], []);',
    'await __shljs.run(__shljs_file, 3, [__shljs.v("cd"), "y"], []);',
  ].join("\n"));
  assert.equal(body("$ builtin export A=${x}"), 'await __shljs.run(__shljs_file, 1, [__shljs.builtin("export"), __shljs.assign("A", __shljs.v((x)))], []);');
  assert.equal(body("$ builtin alias -f up"), 'await __shljs.run(__shljs_file, 1, [__shljs.builtin("alias"), __shljs.assign("up", __shljs.v((up)), true)], []);');
  // The rules of the built-in stay with builtin.
  fails("$ builtin export A=1 | cat", /^t\.shljs:1: the built-in command export cannot be in a pipeline/);
  fails("$ builtin", /^t\.shljs:1: builtin takes the name of a built-in command/);
  fails("$ builtin ls", /builtin takes the name of a built-in command .*, not ls$/);
  fails("$ builtin builtin cd", /builtin takes the name of a built-in command/);
  // A function of the name takes words, not NAME=${...} or -f.
  fails("function$ alias(a, i, o) {}\n$ alias x=${y}", /^t\.shljs:2: alias is a command function here; NAME=\$\{\.\.\.\} and -f work only for the built-in alias/);
  assert.equal(body("function$ alias(a, i, o) {}\n$ alias x=y").split("\n")[1], 'await __shljs.run(__shljs_file, 2, [__shljs.named("alias", alias), "x=y"], []);');
  // A namespace does not override a built-in.
  assert.equal(body('import command * as ns from "m";\n$ cd x\n$ up').split("\n").slice(1).join("\n"), [
    'await __shljs.run(__shljs_file, 2, [__shljs.builtin("cd"), "x"], []);',
    'await __shljs.run(__shljs_file, 3, [__shljs.lookup("up", [ns])], []);',
  ].join("\n"));
});

test("a quoted name is an external command, also that of a built-in (PLAN 5.22)", () => {
  const line = (src) => body(src).split("\n").at(-1);
  assert.equal(line("$ 'cd' x | cat"), 'await __shljs.run(__shljs_file, 1, [__shljs.v("cd"), "x"], [], [[["cat"], []]]);');
  assert.equal(line("$ \"exit\" 1 &"), '__shljs.background(__shljs_file, 1, [[null, () => [[__shljs.v("exit"), "1"], []]]], "\\"exit\\" 1");');
  assert.equal(line("$ 'builtin' cd"), 'await __shljs.run(__shljs_file, 1, [__shljs.v("builtin"), "cd"], []);');
  assert.equal(line("$ 'alias' a=b"), 'await __shljs.run(__shljs_file, 1, [__shljs.v("alias"), "a=b"], []);');
  fails("$ builtin 'cd' x", /builtin takes the name of a built-in command/);
  // NAME=${...} is for the built-in export and alias only.
  assert.equal(body("$ 'export' A=${x}"), 'await __shljs.run(__shljs_file, 1, [__shljs.v("export"), __shljs.joined(__shljs_file, 1, ["A=", __shljs.v((x))], "A=${x}")], []);');
});

test("env (PLAN 5.21)", () => {
  const line = (src) => body(src).split("\n").at(-1);
  assert.equal(line("$ env"), 'await __shljs.run(__shljs_file, 1, [__shljs.builtin("env")], []);');
  assert.equal(line("$ env -i A=1 B=${x} -u C -C ${d} ls -l | cat"),
    'await __shljs.run(__shljs_file, 1, [__shljs.builtin("env"), "-i", __shljs.assign("A", "1"), __shljs.assign("B", __shljs.v((x))), "-u", "C", "-C", __shljs.v((d)), "ls", "-l"], [], [[["cat"], []]]);');
  // The command is named as a first word: a function in scope, a built-in.
  assert.equal(line("function$ up(a, i, o) {}\n$ env -C sub up x"), 'await __shljs.run(__shljs_file, 2, [__shljs.builtin("env"), "-C", "sub", __shljs.named("up", up), "x"], []);');
  assert.equal(line("$ env -C sub cd .."), 'await __shljs.run(__shljs_file, 1, [__shljs.builtin("env"), "-C", "sub", __shljs.builtin("cd"), ".."], []);');
  assert.equal(line("$ env 'cd' x"), 'await __shljs.run(__shljs_file, 1, [__shljs.builtin("env"), __shljs.v("cd"), "x"], []);');
  assert.equal(line("$ env -C sub 'ls'"), 'await __shljs.run(__shljs_file, 1, [__shljs.builtin("env"), "-C", "sub", __shljs.v("ls")], []);');
  // A word after the command is an argument.
  assert.equal(line("$ env ls -i A=1"), 'await __shljs.run(__shljs_file, 1, [__shljs.builtin("env"), "ls", "-i", "A=1"], []);');
  assert.equal(line("$ env ls &"), '__shljs.background(__shljs_file, 1, [[null, () => [[__shljs.builtin("env"), "ls"], []]]], "env ls");');
  fails("$ env -S x", /^t\.shljs:1: env: -S is not supported; env takes -i, -u NAME, -C DIR and NAME=value/);
  fails("$ env -C", /env: -C needs a DIR after it/);
  fails("$ env exit 1", /env cannot run the built-in command exit/);
  fails("$ env alias a=b", /env cannot run the built-in command alias that defines/);
  fails("$ A=1 env ls", /the built-in command env cannot take NAME=value before it/);
  // A quoted env, and ${"env"}, are the external env, and the words after it
  // are as before (PLAN 5.22).
  assert.equal(line("$ 'env' -C sub ls"), 'await __shljs.run(__shljs_file, 1, [__shljs.v("env"), "-C", "sub", "ls"], []);');
  assert.equal(line('$ ${"env"} -C sub ls'), 'await __shljs.run(__shljs_file, 1, [__shljs.v(("env")), "-C", "sub", "ls"], []);');
});

test("a command function called by its name, and import command (PLAN 5.20)", () => {
  const src = [
    'import command { a, b as c } from "m";',
    'import command d from "n";',
    'import command from "o";',
    "function$ f(args, input, output) {",
    "  $ f x",
    "}",
    "function g() {}",
    "$ f | a | c | d | g | command",
    "$ 'f' ${f}",
    "",
  ].join("\n");
  const lines = body(src).split("\n");
  assert.equal(lines[0], '__shljs.command(f); import { a, b as c } from "m";');
  assert.equal(lines[1], 'import d from "n";');
  // `import command from` imports a binding named command.
  assert.equal(lines[2], 'import command from "o";');
  // In its own body, f is the external command.
  assert.equal(lines[4], '  await __shljs.run(__shljs_file, 5, ["f", "x"], []);');
  assert.equal(lines[7], 'await __shljs.run(__shljs_file, 8, [__shljs.named("f", f)], [], [[[__shljs.named("a", a)], []], [[__shljs.named("c", c)], []], [[__shljs.named("d", d)], []], [["g"], []], [["command"], []]]);');
  assert.equal(lines[8], 'await __shljs.run(__shljs_file, 9, [__shljs.v("f"), __shljs.v((f))], []);');
  // Newlines between the words, as JavaScript allows; the lines stay.
  assert.deepEqual(body('import\ncommand\n{ low } from "m";\n$ low\n').split("\n"), ["import ", "", '{ low } from "m";', 'await __shljs.run(__shljs_file, 4, [__shljs.named("low", low)], []);', ""]);
});

test("import command * as: names looked up in the namespaces (PLAN 5.20)", () => {
  const src = [
    'import command * as ns from "m";',
    'import command d, * as ns2 from "n";',
    "import { x } from \"o\";",
    "const y = 1;",
    "$ z | d | x | y | ns",
    "function f(ns) {",
    "  $ z",
    "}",
    "",
  ].join("\n");
  const lines = body(src).split("\n");
  assert.equal(lines[0], 'import * as ns from "m";');
  assert.equal(lines[1], 'import d, * as ns2 from "n";');
  // Only a name that nothing declares is looked up; ns itself is external.
  assert.equal(lines[4], 'await __shljs.run(__shljs_file, 5, [__shljs.lookup("z", [ns, ns2])], [], [[[__shljs.named("d", d)], []], [["x"], []], [["y"], []], [["ns"], []]]);');
  // A parameter hides the namespace ns.
  assert.equal(lines[6], '  await __shljs.run(__shljs_file, 7, [__shljs.lookup("z", [ns2])], []);');
  // Without a namespace, as before.
  assert.equal(body("$ z\n"), 'await __shljs.run(__shljs_file, 1, ["z"], []);\n');
  // default is the key of the default export, not a name there.
  assert.equal(body('import command * as ns from "m";\n$ default\n').split("\n")[1], 'await __shljs.run(__shljs_file, 2, ["default"], []);');
});

test("pattern words (PLAN 5.29)", () => {
  const g = 'import command { bash_like as glob } from "shljs/glob";\n';
  const line2 = (src) => body(g + src).split("\n")[1];
  const pat = (p, text = p) => `__shljs.pattern(glob, ${JSON.stringify(p)}, ${JSON.stringify(text)})`;
  assert.equal(line2("$ ls *.js src/?.[ch]"), `await __shljs.run(__shljs_file, 2, ["ls", ${pat("*.js")}, ${pat("src/?.[ch]")}], []);`);
  // Quoted characters come with \ before them, if glob would read them.
  assert.equal(line2(`$ ls "a*"/*.txt 'b c'?`), `await __shljs.run(__shljs_file, 2, ["ls", ${pat("a\\*/*.txt", "a*/*.txt")}, ${pat("b c?")}], []);`);
  // Not patterns: quoted, a [ without its ], and the values of export and NAME=value.
  assert.equal(line2("$ echo '*' \\? [ -f x ] a[b"), 'await __shljs.run(__shljs_file, 2, ["echo", "*", "?", "[", "-f", "x", "]", "a[b"], []);');
  assert.equal(line2("$ export A=*.txt"), 'await __shljs.run(__shljs_file, 2, [__shljs.builtin("export"), "A=*.txt"], []);');
  assert.equal(line2("$ A=*.txt ls"), 'await __shljs.run(__shljs_file, 2, ["ls"], [{ op: "env", name: "A", target: "*.txt" }]);');
  assert.equal(line2("$ cat < *.log"), `await __shljs.run(__shljs_file, 2, ["cat"], [{ fd: 0, op: "<", target: ${pat("*.log")} }]);`);
  // A glob of one's own.
  assert.match(body("function$ glob(args, input, output) {}\n$ ls *"), /__shljs\.pattern\(glob, "\*", "\*"\)/);
  // No glob in scope, and the browser runtime.
  assert.throws(() => t("$ ls *.js"), (e) => e instanceof TranspileError && e.message === [
    "t.shljs:1: *.js is a pattern, but no glob is in scope. Add one of these:",
    '  import command { shljs as glob } from "shljs/glob";',
    '  import command { bash_like as glob } from "shljs/glob";',
    '  import command { zsh_like as glob } from "shljs/glob";',
    "or quote it ('*.js') to pass it as text. How they differ: docs/REFERENCE.md, section 20.",
  ].join("\n"));
  fails("const glob = 1;\n$ ls *.js", /no glob is in scope/);
  assert.throws(() => transpile(g + "$ ls *.js", { file: "t.shljs", runtimeUrl: "rt", browser: true }), /\*\.js: glob is not made in the browser runtime yet/);
});

test("function$ expressions (PLAN 5.23)", () => {
  // Marked where they are, with for await and await in their bodies.
  assert.equal(body("const up = function$ up(a, i, o) {\n  for (const x of i) o.put(x);\n  $ echo\n};"), [
    "const up = __shljs.commandValue(async function up(a, i, o) {",
    "  for await (const x of i) o.put(x);",
    '  await __shljs.run(__shljs_file, 3, ["echo"], []);',
    "});",
  ].join("\n"));
  assert.equal(body("const tag = (t) => function$ tagged(a, i, o) {};"), "const tag = (t) => __shljs.commandValue(async function tagged(a, i, o) {});");
  assert.equal(body("f(function$ g(a) {}, 1);"), "f(__shljs.commandValue(async function g(a) {}), 1);");
  assert.equal(body("function h() {\n  return function$ g(a) {};\n}"), "function h() {\n  return __shljs.commandValue(async function g(a) {});\n}");
  assert.equal(body("const o = { up: function$ up(a) {} };"), "const o = { up: __shljs.commandValue(async function up(a) {}) };");
  assert.equal(body("class C { up = function$ up(a) {}; }"), "class C { up = __shljs.commandValue(async function up(a) {}); }");
  // No name outside: up is an external command there, as in its own body.
  assert.equal(body("const f = function$ up(a) {\n  $ up\n};\n$ up"), [
    "const f = __shljs.commandValue(async function up(a) {",
    '  await __shljs.run(__shljs_file, 2, ["up"], []);',
    "});",
    'await __shljs.run(__shljs_file, 4, ["up"], []);',
  ].join("\n"));
  // `$ up` where a variable up holds one: an external command, with a
  // warning (S9's review of #86); none for other variables, nor in its body.
  assert.deepEqual(warnings("const up = function$ up(a) {};\n$ echo | up\nlet n = function () {};\n$ n\nconst f = function$ g(a) {\n  $ g\n};\n"),
    ["t.shljs:2: up is a variable that holds a command function, which a command line does not call by name; call it as ${up}, or this runs the external command up"]);
  assert.match(body("const up = function$ up(a) {};\n$ up"), /__shljs\.run\(__shljs_file, 2, \["up"\], \[\]\)/);
  fails("const o = { function$ up(a, i, o) {} };", /^t\.shljs:1: a function\$ cannot be a method of an object; write it as a value: \{ up: function\$ up/);
  fails("class C {\n  static function$ up(a, i, o) {}\n}", /^t\.shljs:2: a function\$ cannot be a method of a class; write it as a field: up = function\$ up/);
  // After an operator word, it is a value (S9's review of #86).
  assert.equal(body("const o = { k: typeof function$ f(a) {}, v: void function$ g(a) {} };"),
    "const o = { k: typeof __shljs.commandValue(async function f(a) {}), v: void __shljs.commandValue(async function g(a) {}) };");
  fails("$ ls | ${function$ up(a, i, o) {}}", /^t\.shljs:1: a function\$ cannot stand in a command line; put it in a variable first/);
  fails("const f = async function$ up(a) {};", /a function\$ is async already/);
});

test("command arrow functions $ (...) => { } (PLAN 5.32)", () => {
  assert.equal(body("const up = $ (a, i, o) => {\n  for (const x of i) o.put(x);\n  $ echo\n};"), [
    "const up = __shljs.commandValue(async (a, i, o) => {",
    "  for await (const x of i) o.put(x);",
    '  await __shljs.run(__shljs_file, 3, ["echo"], []);',
    '}, "up");',
  ].join("\n"));
  // The names JavaScript gives: a property, a field, an assignment, a
  // default value, export default; none where it is passed.
  assert.equal(body("const o = { low: $ (a) => {} };"), 'const o = { low: __shljs.commandValue(async (a) => {}, "low") };');
  assert.equal(body("class C { up = $ () => {}; }"), 'class C { up = __shljs.commandValue(async () => {}, "up"); }');
  assert.equal(body("let q; q = $ (a) => {};"), 'let q; q = __shljs.commandValue(async (a) => {}, "q");');
  assert.equal(body("let cb; cb ||= $ (a) => {};"), 'let cb; cb ||= __shljs.commandValue(async (a) => {}, "cb");');
  assert.equal(body("function h(g = $ (a) => {}) {}"), 'function h(g = __shljs.commandValue(async (a) => {}, "g")) {}');
  assert.equal(body("export default $ (a) => {};"), 'export default __shljs.commandValue(async (a) => {}, "default");');
  assert.equal(body("f($ (a) => {}, 1);"), "f(__shljs.commandValue(async (a) => {}), 1);");
  assert.equal(body('const g = $ (a = f(")"), i) => {};'), 'const g = __shljs.commandValue(async (a = f(")"), i) => {}, "g");');
  // At the start of a line: not a command line (PLAN 5.32).
  assert.equal(body("const up =\n  $ (a, i, o) => {};"), 'const up =\n  __shljs.commandValue(async (a, i, o) => {}, "up");');
  // Without => it is a call of $, with a blank or not; so are o.$(...) and $$(...).
  assert.equal(body('const v = $("#id").hide() + $ (1) + o.$(a) + $$(b);'), 'const v = $("#id").hide() + $ (1) + o.$(a) + $$(b);');
  assert.deepEqual(warnings("const up = $ (a) => {};\n$ up\n"), ["t.shljs:2: up is a variable that holds a command function, which a command line does not call by name; call it as ${up}, or this runs the external command up"]);
  fails("const f = $(a) => {};", /^t\.shljs:1: write \$ \( with a blank: \$ \(args, input, output\) => \{ \.\.\. \}/);
  fails("const f = $ (a) => a;", /^t\.shljs:1: the body of a \$ \(\.\.\.\) => is a block/);
  fails("const f = async $ (a) => {};", /^t\.shljs:1: a \$ \(\.\.\.\) => is async already/);
  fails("$ ls | ${$ (a, i, o) => {}}", /^t\.shljs:1: a \$ \(args, input, output\) => \{ \.\.\. \} cannot stand in a command line/);
  // A command line that begins with ( is still an error.
  fails("$ (ls)", /'\(' in a command line is not supported/);
});

test("export function$ (PLAN 5.31)", () => {
  assert.equal(t("export function$ f(a, i, o) {\n  $ echo\n}"), [
    'import * as __shljs from "rt"; const __shljs_file = "t.shljs"; __shljs.command(f); export async function f(a, i, o) {',
    '  await __shljs.run(__shljs_file, 2, ["echo"], []);',
    "}",
  ].join("\n"));
  assert.equal(body("const x = 1; export default function$ g(a) {}"), "__shljs.command(g); const x = 1; export default async function g(a) {}");
  assert.match(t("export default function$ g(a) {}"), /__shljs\.command\(g\); export default async function g/);
  fails("export default function$(a) {}", /an exported function\$ needs a name/);
  fails("{\n  export function$ f() {}\n}", /export function\$ can stand only at the top level/);
});


// The source map (PLAN 5.34): where a part of the output came from.
test("source maps (PLAN 5.34)", () => {
  const src = [
    "let a = 1;",
    "$ ls ${a + 1} `x${a}` > out",
    "const up = $ (args, input, output) => { for (const x of input) output.put(x); };",
    "  const b = a;",
    "if (a) $ ls",
    "const c = b;",
  ].join("\n");
  const code = transpile(src, { file: "t.shljs", runtimeUrl: "rt", sourceUrl: "file:///t.shljs" });
  const m = /\n\/\/# sourceMappingURL=data:application\/json;charset=utf-8;base64,(.*)\n$/.exec(code);
  assert.ok(m, "a source map at the end");
  const payload = JSON.parse(Buffer.from(m[1], "base64").toString("utf8"));
  assert.deepEqual(payload.sources, ["file:///t.shljs"]);
  assert.deepEqual(payload.sourcesContent, [src]);
  const map = new SourceMap(payload);
  const js = code.slice(0, m.index);
  // [line, column] in src (from 0) of the k-th text in js (k from 0).
  const from = (text, k = 0) => {
    let at = -1;
    for (let n = 0; n <= k; n++) at = js.indexOf(text, at + 1);
    assert.ok(at >= 0, text);
    const before = js.slice(0, at);
    const line = before.split("\n").length - 1;
    const e = map.findEntry(line, at - (before.lastIndexOf("\n") + 1));
    return [e.originalLine, e.originalColumn];
  };
  // The prelude, and copied text: at each word.
  assert.deepEqual(from("import * as __shljs"), [0, 0]);
  assert.deepEqual(from("let a"), [0, 0]);
  assert.deepEqual(from("a = 1"), [0, 4]);
  assert.deepEqual(from("b = a"), [3, 8]);
  assert.deepEqual(from("a;\nif"), [3, 12]);
  // A command line: its code at its $, a ${...} and a template inside it
  // at their places (S9's review, #94), and the code after them at the $
  // again.
  assert.deepEqual(from("await __shljs.run(__shljs_file, 2"), [1, 0]);
  assert.deepEqual(from("a + 1"), [1, 7]);
  assert.deepEqual(from("+ 1"), [1, 9]);
  assert.deepEqual(from("`x${a}`"), [1, 14]);
  assert.deepEqual(from("{ fd: 1"), [1, 0]);
  // A command arrow function: async at its $, its body as it is.
  assert.deepEqual(from("async (args"), [2, 11]);
  assert.deepEqual(from("output.put(x)"), [2, 63]);
  // A body without braces: the command line at its $.
  assert.deepEqual(from("{ await __shljs.run(__shljs_file, 5"), [4, 7]);
  assert.deepEqual(from("c = b"), [5, 6]);
  // A #! line gives way to the prelude; the lines after it keep their places.
  const shebang = transpile("#!/usr/bin/env shljs\nlet z = 1;", { file: "t.shljs", runtimeUrl: "rt", sourceUrl: "file:///t.shljs" });
  const p2 = JSON.parse(Buffer.from(/base64,(.*)\n$/.exec(shebang)[1], "base64").toString("utf8"));
  const e2 = new SourceMap(p2).findEntry(1, 4);
  assert.deepEqual([e2.originalLine, e2.originalColumn], [1, 4]);
  // None without sourceUrl, nor in the interactive mode.
  assert.doesNotMatch(transpile(src, { file: "t.shljs", runtimeUrl: "rt" }), /sourceMappingURL/);
  assert.doesNotMatch(transpile("$ ls ${1}", { file: "repl", repl: true, sourceUrl: "file:///t.shljs" }).code, /sourceMappingURL/);
});
