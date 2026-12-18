// bashroom (PLAN 5.44): a real interactive bash, whose working directory and
// environment variables come back to ShlJS, and whose functions and aliases
// come back the next time. The commands are sent on the standard input, as
// no terminal is here; the line editing, Ctrl-C, Ctrl-Z and full-screen
// commands of a terminal are not tested (M1 tried them with expect,
// shima3/shljs#230). And `$ bashroom cmd |$ f` (PLAN 5.45), whose function
// gets the standard output and input of the bash command.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { transpile } from "../src/transpile.js";

const bin = fileURLToPath(new URL("../bin/shljs.js", import.meta.url));
const windows = process.platform === "win32";

// A home whose ~/.bashrc exports RC_X and makes the prompt empty, and a
// folder sub to go to.
const base = realpathSync.native(mkdtempSync(join(tmpdir(), "shljs-bashroom-")));
const homeDir = join(base, "home");
mkdirSync(homeDir);
writeFileSync(join(homeDir, ".bashrc"), "export RC_X=rc\nPS1=\n");
mkdirSync(join(base, "sub"));
test.after(() => rmSync(base, { recursive: true, force: true }));

// Runs src as a script in base, with input on its standard input and the
// changes of env in its environment (undefined removes a name).
const run = (src, input, env = {}) => {
  const file = join(base, "t.shljs");
  writeFileSync(file, src);
  const e = { ...process.env, HOME: homeDir, ...env };
  for (const [n, v] of Object.entries(env)) if (v === undefined) delete e[n];
  return spawnSync(process.execPath, [bin, file], { cwd: base, input, encoding: "utf8", env: e });
};

test("bashroom brings back the working directory and the environment, and keeps functions and aliases (PLAN 5.44)", () => {
  const r = run([
    "$ bashroom",
    'console.log(JSON.stringify([process.cwd(), env.A, env.B ?? null, env.C, env.RC_X ?? null]));',
    "$ bashroom",
    'console.log("done", process.cwd() === ' + JSON.stringify(base) + ");",
    "",
  ].join("\n"), [
    // The first room: its status 4 is not a failure.
    "cd sub", "export A=one", "unset B", "f() { echo f:$1; }", "alias hi='echo hi'", "false", "exit 4",
    // The second room: in sub, with the function and the alias.
    "f a; hi; echo A=$A; cd ..", "exit",
    "",
  ].join("\n"), { B: "b0", C: "c0", RC_X: undefined });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stdout.trim().split(/\r?\n/), [
    JSON.stringify([join(base, "sub"), "one", null, "c0", null]),
    "f:a", "hi", "A=one",
    "done true",
  ]);
});

test("bashroom without bash, and after exec (PLAN 5.44)", () => {
  const empty = join(base, "empty");
  mkdirSync(empty, { recursive: true });
  const none = run("$ bashroom\n", "", { PATH: empty, Path: undefined });
  assert.equal(none.status, 127);
  assert.match(none.stderr, /bashroom: bash: command not found/);
  const gone = run('$ bashroom\nconsole.log("after", process.cwd() === ' + JSON.stringify(base) + ");\n", "cd sub\nexec true\n");
  assert.equal(gone.status, 0, gone.stderr);
  assert.equal(gone.stdout.trim(), "after true");
  assert.match(gone.stderr, /bashroom: bash ended without writing its state \(by exec, a signal, or a trap on EXIT of your own\); nothing came back/);
});

test("bashroom alone takes no arguments, does not go in a pipeline, and is not in the browser runtime (PLAN 5.44, 5.45)", () => {
  const t = (src, opts = {}) => transpile(src, { file: "t.shljs", ...opts });
  // After bashroom, the rest of the line is a command of bash; without |$
  // and the rest, it runs with the stdio of ShlJS (PLAN 5.45, 5.53).
  for (const [src, text] of [["$ bashroom x", "x"], ["$ bashroom | cat", "| cat"], ["$ bashroom > out.txt", "> out.txt"], ["$ bashroom a |$b", "a |$b"], ["$ bashroom a ||$ b", "a ||$ b"], ["$ bashroom a && b", "a && b"]]) {
    assert.match(t(src, { runtimeUrl: "rt" }), new RegExp(`void await __shljs\\.bashroomIO\\(__shljs_file, 1, ${JSON.stringify(JSON.stringify(text)).slice(1, -1).replace(/[|$]/g, "\\$&")}, \\{  \\}, \\{  \\}\\);`), src);
  }
  // Before a comment of bash too (M1's review of #243).
  for (const src of ["$ bashroom &", "$ bashroom sleep 1 &", "$ Q=1 bashroom sleep 1 & ", "$ bashroom sleep 1 & # in the background", "$ bashroom sleep 1 &# x"]) {
    assert.throws(() => t(src), /a & at the end of \$ bashroom cmd \.\.\. is not made/, src);
  }
  assert.throws(() => t("$ builtin bashroom x"), /bashroom takes no arguments/);
  assert.throws(() => t("$ bashroom 'a |$ f"), /an unterminated quote of bash/);
  assert.throws(() => t("$ bashroom |$ f"), /needs a command of bash before \|\$/);
  assert.throws(() => t("$ bashroom a |$ "), /\|\$ needs a function after it/);
  assert.throws(() => t("$ bashroom a |$ f", { runtimeUrl: "rt", browser: true }), /bashroom is not made in the browser runtime/);
  assert.throws(() => t("$ A=1 bashroom"), /NAME=value before bashroom needs a command of bash after it/);
  assert.throws(() => t("$ env bashroom"), /env cannot run the built-in command bashroom/);
  assert.throws(() => t("$ bashroom", { runtimeUrl: "rt", browser: true }), /bashroom is not made in the browser runtime/);
  assert.match(t("$ bashroom"), /__shljs\.builtin\("bashroom"\)/);
});

// On Windows, Path is the name of PATH in process.env; the test of no bash
// above sets PATH, which is the same name there.
if (windows) test("the bash of the room on Windows is that of Git Bash", () => {
  // Git Bash says msys on S5, and cygwin in the CI of GitHub.
  const r = run("$ bashroom\nconsole.log(process.cwd());\n", "echo $OSTYPE\ncd sub\nexit\n");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^(msys|cygwin)\r?\n/);
  assert.equal(r.stdout.split(/\r?\n/)[1], join(base, "sub"));
});

// Runs src as a script in base with HOME (no ~/.bashrc needed here) and
// returns its standard output; it must succeed.
const ok = (src, input = "") => {
  const r = run(src, input);
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.replaceAll("\r\n", "\n");
};

test("bashroom cmd |$ f: the standard input and output of a bash command go to a function (PLAN 5.45)", () => {
  assert.equal(ok([
    "$ bashroom sort -u | head -n 2 |$ async (input, output) => {",
    '  output.end("b\\na\\nb\\n");',
    "  for await (const chunk of input) process.stdout.write(chunk);",
    "}",
    'const show = async (input, output) => { output.end(); input.setEncoding("utf8"); for await (const c of input) process.stdout.write(c); };',
    // Quotes and \ of bash, also on Windows; |$ in quotes and |$x are bash.
    String.raw`$ bashroom x=cat; echo 'a |$ b' "x|$ y" $'q\'|$ ' {1,2} $((6*7)) \"\\ |$x |$ show`,
    // The working directory of ShlJS, and a function in a command line.
    "$ cd sub",
    "function f() {",
    '  $ bashroom basename "$PWD" |$ show',
    "}",
    "f();",
    "",
  ].join("\n")), "a\nb\n" + String.raw`a |$ b x|$ y q'|$  1 2 42 "` + "\\\nsub\n");
});

test("bashroom cmd |$ f: failures, break, a throw, and the functions of the room (PLAN 5.45)", () => {
  assert.equal(ok([
    'const show = async (input, output) => { output.end(); input.setEncoding("utf8"); for await (const c of input) process.stdout.write(c); };',
    "try {",
    "  $ bashroom echo out; exit 3 |$ show",
    '} catch (e) { console.log("caught", e.message, e.status); }',
    // Stopping to read is no failure; nor is a command that does not read.
    "$ bashroom yes |$ async (input) => { for await (const c of input) break; } // a comment",
    '$ bashroom true |$ async (input, output) => { output.write("x\\n".repeat(100000)); }',
    "try {",
    '  $ bashroom sleep 5 |$ async () => { throw new Error("mine"); }',
    '} catch (e) { console.log("caught", e.message); }',
    // The functions and aliases of the room.
    "$ bashroom",
    "$ bashroom hi; f |$ show",
    'console.log("done");',
    "",
  ].join("\n"), "f() { echo f:in-room; }\nalias hi='echo hi'\nexit\n"), [
    "out", "caught bashroom: exit status 3 3",
    "caught mine",
    "hi", "f:in-room",
    "done", "",
  ].join("\n"));
});

test("bashroom cmd |$ f in the transpiled code: await and async (PLAN 5.45)", () => {
  const t = (src) => transpile(src, { file: "t.shljs", runtimeUrl: "rt" });
  const code = t("function g() {\n  $ bashroom ls |$ (i, o) => {\n    $ echo in\n  }\n}\n$ bashroom ls |$ h; x();\n");
  assert.match(code, /async function g\(\) \{\n  await __shljs\.bashroomPipe\(__shljs_file, 2, "ls", null, __shljs\.commandValue\(async \(i, o\) => \{\n    await __shljs\.run\(__shljs_file, 3, \["echo", "in"\], \[\]\);\n  \}\)\n\);\}/);
  assert.match(code, /await __shljs\.bashroomPipe\(__shljs_file, 6, "ls", null, h\); x\(\);/);
});

test("bashroom cmd |$ f: a function written there is async with for await; unread input is closed (PLAN 5.45)", () => {
  assert.equal(ok([
    "$ bashroom sort |$ (input, output) => {",
    '  output.end("b\\na\\n");',
    "  for (const c of input) process.stdout.write(c);",
    "}",
    '$ bashroom echo 1 |$ input => { for (const c of input) process.stdout.write("arrow " + c); }',
    '$ bashroom echo 2 |$ function (input) { for (const c of input) process.stdout.write("function " + c); }',
    '$ bashroom echo 3 |$ async function (input) { for (const c of input) process.stdout.write("async " + c); }',
    // A function that does not read: yes ends (M1's review of #232).
    '$ bashroom yes |$ () => { console.log("did not read"); }',
    // A data listener left on input reads on: the command is waited for.
    "function g(input, output) {",
    '  input.on("data", (c) => process.stdout.write("g got " + c));',
    '  output.end("b\\na\\n");',
    "}",
    "$ bashroom sleep 1; sort |$ (input, output) => g(input, output)",
    'console.log("done");',
    "",
  ].join("\n")), "a\nb\narrow 1\nfunction 2\nasync 3\ndid not read\ng got a\nb\ndone\n");
});

test("bashroom cmd <$ x >$ y 2>$ z: the value of each variable tells how (PLAN 5.46)", () => {
  assert.equal(ok([
    'import { DataStream } from "shljs";',
    // Strings, a Buffer and a constant input.
    'let sorted = "";',
    'const text = "b\\na\\nb\\n";',
    "$ bashroom sort -u <$ text >$ sorted",
    "console.log(JSON.stringify(sorted));",
    "let buf = Buffer.alloc(0);",
    "$ bashroom printf 'x\\ny' >$ buf",
    "console.log(Buffer.isBuffer(buf), JSON.stringify(buf.toString()));",
    'let e = "";',
    "$ bashroom echo err >&2 2>$ e",
    "console.log(JSON.stringify(e));",
    // An iterable as lines of the input; a data stream to append to.
    'const pq = ["p", "q"];',
    "const d = new DataStream();",
    "$ bashroom tr a-z A-Z <$ pq >$ d",
    "$ bashroom echo three >$ d",
    "d.close();",
    'for await (const l of d) console.log("line", l);',
    // Without &, undefined gets a Readable of the whole output; a Readable
    // there gets the new output after it, and is an input as bytes.
    "$ bashroom echo 1 >$ out",
    "$ bashroom echo 2 >$ out",
    'for await (const c of out) process.stdout.write("out " + c);',
    "$ bashroom printf 'b\\na\\n' >$ r",
    "$ bashroom sort <$ r >$ s2",
    'for await (const c of s2) process.stdout.write("sorted " + c);',
    // With &: streams, and the line returns at once; wait waits.
    "$ bashroom sort -r <$ i >$ o &",
    'i.end("a\\nc\\nb\\n");',
    'for await (const c of o) process.stdout.write("stream " + c);',
    "$ wait",
    // The reader of a data stream stops first: no failure.
    "const y = new DataStream();",
    '(async () => { for await (const l of y) { console.log("yes", l); break; } })().then(() => {});',
    "$ bashroom yes >$ y",
    // A failure: thrown by the line, or by wait.
    "let z;",
    "try {",
    '  $ bashroom exit 3 <$ text',
    '} catch (err) { console.log("caught", err.message); }',
    "$ bashroom exit 4 >$ z &",
    "try {",
    "  $ wait",
    '} catch (err) { console.log("wait threw", err.message); }',
    "",
  ].join("\n")), [
    '"a\\nb\\n"',
    'true "x\\ny"',
    '"err\\n"',
    "line P", "line Q", "line three",
    "out 1", "out 2",
    "sorted a", "b",
    "stream c", "b", "a",
    "yes y",
    "caught bashroom: exit status 3",
    "wait threw bashroom: exit status 4",
    "",
  ].join("\n"));
});

test("bashroom cmd <$ x >$ y 2>$ z: errors (PLAN 5.46)", () => {
  const t = (src) => transpile(src, { file: "t.shljs", runtimeUrl: "rt" });
  assert.throws(() => t("$ bashroom a >$ x >$ y"), /bashroom takes >\$ once/);
  assert.throws(() => t("$ bashroom a >$ x y"), /after <\$, >\$ or 2>\$ of bashroom, only <\$ NAME, >\$ NAME, 2>\$ NAME and a & at the end can be written/);
  assert.throws(() => t("$ bashroom a >$ x & >$ y"), /only <\$ NAME, >\$ NAME, 2>\$ NAME and a & at the end/);
  assert.match(t("let x;\n$ bashroom a >$ x & // c"), /bashroomIO\(__shljs_file, 2, "a", \{ 1: x \}, \{  \}, true\)\);/);
  assert.throws(() => t("$ bashroom >$ x"), /needs a command of bash before <\$, >\$ or 2>\$/);
  assert.throws(() => t("if (c) $ bashroom a >$ nn"), /bashroom: nn is not declared/);
  // <<$ and >>$ stay bash; a2>$ is >$ after the word a2.
  // A comment of bash: a |$ or >$ in it is not looked at, nor a quote.
  assert.match(t("$ bashroom ls # don't |$ f >$ x"), /bashroomIO\(__shljs_file, 1, "ls # don't \|\$ f >\$ x", \{  \}, \{  \}\);/);
  assert.match(t("$ bashroom echo a#b '#' ${#x} >$ o"), /"echo a#b '#' \$\{#x\}", \{ 1: o \}/);
  assert.match(t("$ bashroom a <<$ x"), /bashroomIO\(__shljs_file, 1, "a <<\$ x", \{  \}, \{  \}\);/);
  assert.match(t("$ bashroom a2>$ x"), /"a2", \{ 1: x \}/);
  assert.match(t("$ bashroom a 2>$ x"), /"a", \{ 2: x \}/);
  assert.match(t("$ bashroom a '>$ q' >$ x"), /"a '>\$ q'", \{ 1: x \}/);
  // Declared with let where not declared; a constant is not assigned.
  assert.match(t("$ bashroom a <$ i >$ o"), /let i, o; void \(\{ 0: i, 1: o \} = await __shljs\.bashroomIO\(/);
  assert.match(t("const c = 1;\nlet o;\n$ bashroom a <$ c >$ o"), /\nvoid \(\{ 1: o \} = await __shljs\.bashroomIO\(__shljs_file, 3, "a", \{ 0: c, 1: o \}, \{ 0: "c" \}\)\);/);
  assert.match(t("const c = 1;\n$ bashroom a <$ c"), /\nvoid await __shljs\.bashroomIO\(__shljs_file, 2, "a", \{ 0: c \}, \{ 0: "c" \}\);/);
  assert.match(t("let o;\nif (x) $ bashroom a >$ o"), /if \(x\) void \(\{ 1: o \} = await/);
  // Runtime errors: values that cannot be, and a constant to replace.
  const r = (src) => run(src, "");
  assert.match(r("let x = 1;\n$ bashroom true >$ x\n").stderr, /bashroom: >\$ takes undefined, a string, a Buffer, a Readable, a data stream or a Writable, not/);
  assert.match(r('const s = "";\n$ bashroom true >$ s\n').stderr, /s is a constant; >\$ replaces a string, a Buffer or a Readable/);
  assert.match(r('let s = "";\n$ bashroom true <$ i >$ s &\n').stderr, />\$ with a string or a Buffer cannot be on a line with &/);
  assert.match(r("$ bashroom cat <$ i\n").stderr, /<\$ with undefined gets the input of the command, which cannot be written before the line returns: end the line with &/);
  // ShlJS ends before bash starts: no error of a missing script.
  const early = r("$ bashroom echo x >$ o &\nprocess.exit(0);\n");
  assert.doesNotMatch(early.stderr, /No such file/);
});

test("a writer started as const w = (async () => ...)() lets the reader read (PLAN 5.47, shima3/shljs#234)", () => {
  assert.equal(ok([
    'import { DataStream } from "shljs";',
    "const d = new DataStream();",
    "const w = (async () => {",
    "  $ bashroom yes >$ d",
    "})();",
    "let n = 0;",
    "for await (const l of d) if (++n === 3) break;",
    "await w;",
    'console.log("read", n);',
    "",
  ].join("\n")), "read 3\n");
});

test("bashroom cmd >$ x shows no value in the interactive mode (PLAN 5.46)", () => {
  const bin = fileURLToPath(new URL("../bin/shljs.js", import.meta.url));
  const r = spawnSync(process.execPath, [bin, "--norc", "--sh"], {
    encoding: "utf8",
    input: "bashroom echo 1 >$ out\nbashroom echo 2 >$ out\n$\nfor await (const c of out) process.stdout.write(String(c))\n",
  });
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, "$ $ $ > 1\n2\n> ");
});

test("bashroom cmd >$ w 2>$ w: a Writable gets the bytes, and is not ended (PLAN 5.51)", () => {
  const out = ok([
    'import { createServer, get } from "node:http";',
    'import { Writable } from "node:stream";',
    // A Writable that keeps what it gets, as a constant; not ended.
    "const got = [];",
    "const w = new Writable({ write(c, e, cb) { got.push(String(c)); cb(); } });",
    "$ bashroom printf 'a\\nb\\n' >$ w",
    "$ bashroom echo err >&2 2>$ w",
    "$ bashroom printf bg >$ w &",
    "$ wait",
    'console.log(JSON.stringify(got.join("")), w.writableEnded);',
    // The same Writable for both: by two pipes, in either order.
    "got.length = 0;",
    "$ bashroom echo one; echo two >&2 >$ w 2>$ w",
    'console.log(got.join("").split("\\n").sort().join(","));',
    // The response of a server, ended after the line.
    "const server = createServer(async (req, res) => {",
    '  res.writeHead(200, { "content-type": "text/plain" });',
    "  $ bashroom seq 3 >$ res",
    "  res.end();",
    "});",
    'await new Promise((r) => server.listen(0, "127.0.0.1", r));',
    'const body = await new Promise((r) => get(`http://127.0.0.1:${server.address().port}/`, (m) => { let s = ""; m.on("data", (c) => (s += c)); m.on("end", () => r(s)); }));',
    "server.close();",
    "console.log(JSON.stringify(body));",
    // A failure is thrown, and the Writable is not ended.
    "try {",
    "  $ bashroom echo x; exit 5 >$ w",
    '} catch (e) { console.log("caught", e.message, w.writableEnded); }',
    "",
  ].join("\n"));
  assert.equal(out, [
    '"a\\nb\\nerr\\nbg" false',
    ",one,two",
    '"1\\n2\\n3\\n"',
    "caught bashroom: exit status 5 false",
    "",
  ].join("\n"));
});

test("bashroom cmd >$ w: a Writable that closes first is no failure; errors (PLAN 5.51)", () => {
  assert.equal(ok([
    'import { Writable } from "node:stream";',
    // Closed after some bytes: yes ends when it writes next.
    "let n = 0;",
    "const w = new Writable({ write(c, e, cb) { if (++n === 3) this.destroy(); cb(); } });",
    "$ bashroom yes >$ w",
    'console.log("closed", n >= 3);',
    // Closed before the line: no failure either.
    "const d = new Writable({ write(c, e, cb) { cb(); } });",
    "d.destroy();",
    "$ bashroom yes >$ d",
    'console.log("done");',
    "",
  ].join("\n")), "closed true\ndone\n");
  // A command that does not write (sleep): closing the Writable stops the
  // bash and what it started, and the line returns (M1's review of
  // shima3/shljs#240).
  assert.equal(ok([
    'import { Writable } from "node:stream";',
    'import { readFileSync } from "node:fs";',
    "const q = new Writable({ write(c, e, cb) { cb(); } });",
    "setTimeout(() => q.destroy(), 300);",
    "const t0 = Date.now();",
    "$ bashroom sleep 100 & echo $! > sleep.pid; wait >$ q",
    'console.log("returned", Date.now() - t0 < 20000);',
    "await new Promise((r) => setTimeout(r, 500));",
    'const pid = Number(readFileSync("sleep.pid", "utf8"));',
    "let left = false;",
    windows ? "" : "try { process.kill(pid, 0); left = true; } catch {}",
    'console.log("left", left);',
    "",
  ].join("\n")), "returned true\nleft false\n");
  const r = (src) => run(src, "");
  assert.match(r('import { Writable } from "node:stream";\nconst w = new Writable();\n$ bashroom cat <$ w\n').stderr, /bashroom: <\$ takes undefined, a string, a Buffer, a Readable or an iterable, not/);
});

test("NAME=value bashroom cmd: a value of ShlJS goes to the command only (PLAN 5.52)", () => {
  assert.equal(ok([
    "const q = \"a b\\nc'd\";",
    "const name = \"x\";",
    // |$ and >$; a fixed value, a value joined with text; quoted in bash.
    "$ Q=${q} R=lit bashroom printf '%s|%s\\n' \"$Q\" \"$R\" |$ async (input) => { for await (const c of input) process.stdout.write(c); }",
    'let out = "";',
    "$ Q=${q} N=pre-${name}.txt bashroom printf '[%s][%s]' \"$Q\" \"$N\" >$ out",
    "console.log(JSON.stringify(out), env.Q === undefined, env.N === undefined);",
    // A value written in bash after bashroom stays bash.
    'let o2 = "";',
    "$ bashroom Q=bash printenv Q >$ o2",
    "console.log(JSON.stringify(o2));",
    "",
  ].join("\n")), [
    "a b", "c'd|lit",
    "\"[a b\\nc'd][pre-x.txt]\" true true",
    '"bash\\n"',
    "",
  ].join("\n"));
  const t = (src) => transpile(src, { file: "t.shljs", runtimeUrl: "rt" });
  assert.match(t("let o;\n$ Q=${q} bashroom a >$ o"), /bashroomIO\(__shljs_file, 2, "a", \{ 1: o \}, \{  \}, false, \[\["Q", __shljs\.v\(\(q\)\)\]\]\)\);/);
  assert.match(t("$ Q=x bashroom a |$ f"), /bashroomPipe\(__shljs_file, 1, "a", \[\["Q", "x"\]\], /);
  assert.match(t("$ bashroom a |$ f"), /bashroomPipe\(__shljs_file, 1, "a", null, /);
  assert.throws(() => t("$ Q=x bashroom"), /NAME=value before bashroom needs a command of bash after it/);
  assert.throws(() => t("$ env Q=x bashroom a |$ f"), /bashroom/);
  // bashroom as a later word is a word.
  assert.match(t("$ Q=x echo bashroom"), /__shljs\.run\(/);
});

test("bashroom cmd alone: the stdio of ShlJS, waited for (PLAN 5.53)", () => {
  const r = run([
    'const f = "x y.txt";',
    '$ F=${f} bashroom echo hi > "$F"; cat "$F"; rm -f "$F" # a comment of bash',
    "try {",
    "  $ bashroom echo out; echo err >&2; exit 3",
    '} catch (e) { console.log("caught", e.message, e.status); }',
    "function g() {",
    "  $ bashroom echo in g",
    "}",
    "g();",
    'console.log("end");',
    "",
  ].join("\n"), "");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.replaceAll("\r\n", "\n"), "hi\nout\ncaught bashroom: exit status 3 3\nin g\nend\n");
  assert.equal(r.stderr.replaceAll("\r\n", "\n"), "err\n");
});
