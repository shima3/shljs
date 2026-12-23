// brushroom (PLAN 5.54), stage 1: `$ brushroom cmd ...` runs the bash text
// in the shell of brush, which the addon (brush/, `npm run build-brush`)
// keeps as long as the process. The tests that run it are skipped when the
// addon is not built; the errors of the transpiler are not.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { brushIsOld, loadBrush } from "../src/brush.js";
import { transpile } from "../src/transpile.js";

const bin = fileURLToPath(new URL("../bin/shljs.js", import.meta.url));
const windows = process.platform === "win32";
const skip = loadBrush() ? false : "the addon of brush is not built (npm run build-brush)";
// For what was fixed after 0.1.0, the addon that npm gives without cargo.
const skipOld = skip || (brushIsOld(loadBrush()) ? "the addon of brush is too old (npm run build-brush)" : false);

// The workflows of brush (.github/workflows/brush*.yml, PLAN 5.54 stage 4)
// set SHLJS_BRUSH_REQUIRED=1: there a build that left no addon fails,
// instead of skipping the tests that need it.
test("brushroom: the addon is there when SHLJS_BRUSH_REQUIRED is set (PLAN 5.54, stage 4)", { skip: !process.env.SHLJS_BRUSH_REQUIRED && "SHLJS_BRUSH_REQUIRED is not set" }, () => {
  assert.ok(loadBrush(), "the addon of brush is not built (npm run build-brush)");
});

const base = realpathSync.native(mkdtempSync(join(tmpdir(), "shljs-brushroom-")));
mkdirSync(join(base, "sub"));
test.after(() => rmSync(base, { recursive: true, force: true }));

const script = (src) => {
  const file = join(base, "t.shljs");
  writeFileSync(file, src);
  return file;
};
const run = (src, env = {}) => spawnSync(process.execPath, [bin, script(src)], { cwd: base, encoding: "utf8", env: { ...process.env, ...env } });
const lines = (r) => r.stdout.trim().split(/\r?\n/);

test("brushroom: the wrong forms are errors of the transpiler, and the forms of bashroom are made (PLAN 5.54)", () => {
  const bad = (src, message) => assert.throws(() => transpile(src, { file: "t.shljs", runtimeUrl: "rt" }), message, src);
  bad("$ brushroom\n", /brushroom needs a command of bash after it/);
  bad("$ X=1 brushroom\n", /NAME=value before brushroom needs a command of bash after it/);
  bad("$ brushroom echo hi |$ \n", /\|\$ needs a function after it: \$ brushroom cmd/);
  bad("$ brushroom sort <$ x >$ y >$ z\n", /brushroom takes >\$ once/);
  bad("$ brushroom sort >$ x y\n", /after <\$, >\$ or 2>\$ of brushroom, only/);
  bad("$ brushroom sleep 1 &\n", /a & at the end of \$ brushroom cmd \.\.\. is not made/);
  bad('$ brushroom echo "x\n', /an unterminated quote of bash in \$ brushroom/);
  bad("$ echo a | brushroom echo b\n", /brushroom is written as \$ brushroom cmd \.\.\., alone on its line/);
  assert.throws(() => transpile("$ brushroom echo hi\n", { file: "t.shljs", runtimeUrl: "rt", browser: true }), /brushroom is not made in the browser runtime/);
  const js = (src) => transpile(src, { file: "t.shljs", runtimeUrl: "rt" });
  // The rest of the line is bash: && and quoted |$, and a comment of bash.
  assert.match(js("$ brushroom echo 'a |$ b' && echo c # x >$ y\n"), /__shljs\.brushroomIO\(__shljs_file, 1, "echo 'a \|\$ b' && echo c # x >\$ y", \{  \}, \{  \}\)/);
  assert.match(js("$ brushroom sort |$ f\n"), /__shljs\.brushroomPipe\(__shljs_file, 1, "sort", null, f\n\);/);
  assert.match(js("$ Q=${q} brushroom sort <$ a >$ b &\n"), /let a, b; void \(\{ 0: a, 1: b \} = await __shljs\.brushroomIO\(__shljs_file, 1, "sort", \{ 0: a, 1: b \}, \{  \}, true, \[\["Q", /);
});

test("brushroom: without the addon, status 127 (PLAN 5.54)", () => {
  const r = run("try {\n  $ brushroom echo hi\n} catch (e) { console.log(e.status, e.message); }\n", { SHLJS_BRUSH: join(base, "none.node") });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^127 brushroom: the addon of brush is not there/);
});

test("brushroom: variables and functions stay; the working directory and the environment are those of ShlJS (PLAN 5.54)", { skip }, () => {
  const r = run([
    '$ brushroom X=one; f() { echo "f:$1"; }; arr=(p q r); cd sub',
    "$ brushroom echo \"$X\"; f a; echo \"${arr[2]}\"; pwd   # a comment of bash |$ x",
    "$ cd sub",
    "env.E1 = 'e1';",
    '$ brushroom pwd; echo "E1=$E1"; export E2=e2',
    "delete env.E1;",
    "$ cd ..",
    '$ brushroom echo "E1=${E1-unset} E2=${E2-unset}"; pwd',
    "function$ where() {",
    "  $ brushroom pwd",
    "}",
    "$ env -C sub where",
    "",
  ].join("\n"));
  assert.equal(r.status, 0, r.stderr);
  const sub = join(base, "sub");
  assert.deepEqual(lines(r), ["one", "f:a", "r", base, sub, "E1=e1", "E1=unset E2=unset", base, sub]);
});

test("brushroom: PWD is the working directory, and a cd in the text before leaves no OLDPWD (PLAN 5.54, S9's review of #251)", { skip }, () => {
  const env = { ...process.env };
  delete env.OLDPWD;
  delete env.PWD;
  const r = spawnSync(process.execPath, [bin, script([
    '$ brushroom echo "$PWD ${OLDPWD-unset}"; cd sub',
    '$ brushroom echo "$PWD ${OLDPWD-unset}"',
    "",
  ].join("\n"))], { cwd: base, encoding: "utf8", env });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(lines(r), [`${base} unset`, `${base} unset`]);
});

test("brushroom: a status other than 0 is a failure, and the shell goes on (PLAN 5.54)", { skip }, () => {
  const r = run([
    "for (const t of ['false', 'exit 3', \"echo 'x\"]) {",
    "  env.T = t;",
    "  try {",
    "    $ brushroom X=kept; eval \"$T\"",
    "  } catch (e) { console.log(e.status, e.message); }",
    "}",
    "async function g() {",
    "  $ brushroom echo \"in g $X\"",
    "}",
    "await g();",
    "",
  ].join("\n"));
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(lines(r), ["1 brushroom: exit status 1", "3 brushroom: exit status 3", "2 brushroom: exit status 2", "in g kept"]);
  assert.match(r.stderr, /unterminated/);
});

// An async function called at once into a variable is not waited for
// (PLAN 5.47), so that two run at a time.
test("brushroom: two at a time run one after the other, and brush.NAME is an error meanwhile (PLAN 5.54)", { skip }, () => {
  const r = run([
    "const a = (async () => {",
    "  $ brushroom for ((i = 0; i < 50000; i++)); do :; done; X=1; echo first",
    "})();",
    "const b = (async () => {",
    '  $ brushroom echo "second $X"',
    "})();",
    "for (const f of [() => brush.X, () => { brush.Y = 1; }, () => delete brush.Y]) {",
    "  try { f(); } catch (e) { console.log(e.constructor.name, e.message); }",
    "}",
    "await a;",
    "await b;",
    "console.log(brush.X);",
    "",
  ].join("\n"));
  assert.equal(r.status, 0, r.stderr);
  const busy = "TypeError brush: a brushroom is running; await it first";
  assert.deepEqual(lines(r), [busy, busy, busy, "first", "second 1", "1"]);
});

test("brush.NAME reads and writes the variables of the shell (PLAN 5.54, stage 2)", { skip }, () => {
  const r = run([
    'brush.files = ["a.txt", "b c.txt"];',
    'brush.sparse = Object.assign([], { 0: "x", 5: "y" });',
    "brush.n = 42;",
    'brush.m = { k: "v", "a b": "c" };',
    '$ brushroom echo "${#files[@]} ${files[1]} ${!sparse[@]} $n ${m[a b]}"; declare -A out=([p]=q); arr=(1 2); s=str; unset n; declare -x EX=1',
    "console.log(JSON.stringify([brush.files, brush.sparse, brush.out, Object.getPrototypeOf(brush.out), brush.arr, brush.s, brush.n, brush.nothing, 's' in brush, 'n' in brush]));",
    "delete brush.s;",
    'console.log(brush.s, brush.EX, typeof brush.PATH);',
    '$ brushroom echo "s=${s-unset}"; readonly RO=1',
    "const tries = [",
    '  () => { brush.PATH = "x"; }, () => delete brush.HOME, () => { brush["a-b"] = 1; }, () => brush["1x"],',
    "  () => { brush.f = () => 1; }, () => { brush.o = { a: { b: 1 } }; }, () => { brush.a = [null]; }, () => { brush.d = new Date(0); },",
    "  () => { brush.RO = 2; },",
    "];",
    "for (const f of tries) {",
    "  try { f(); console.log('no error'); } catch (e) { console.log(e.constructor.name, e.message); }",
    "}",
    "{ const brush = 1; console.log(brush); }",
    "",
  ].join("\n"));
  assert.equal(r.status, 0, r.stderr);
  const take = (name, what) => `TypeError brush: ${name} takes a string, a number, or an array or a plain object of strings and numbers, not ${what}`;
  assert.deepEqual(lines(r), [
    "2 b c.txt 0 5 42 c",
    JSON.stringify([["a.txt", "b c.txt"], ["x", null, null, null, null, "y"], { p: "q" }, null, ["1", "2"], "str", null, null, true, false]),
    "undefined 1 string",
    "s=unset",
    "TypeError brush: PATH is an environment variable of the shell: write env.PATH",
    "TypeError brush: HOME is an environment variable of the shell: write env.HOME",
    "TypeError brush: a-b is not a name of a variable of bash",
    "TypeError brush: 1x is not a name of a variable of bash",
    take("f", "a function"),
    "TypeError brush: o: an array or a plain object for brush takes strings and numbers, not an object",
    "TypeError brush: a: an array or a plain object for brush takes strings and numbers, not null",
    take("d", "an object"),
    "TypeError brush: RO is readonly in the shell",
    "1",
  ]);
});

test("brush.NAME without the addon: status 127 (PLAN 5.54, stage 2)", () => {
  const r = run("try { brush.X; } catch (e) { console.log(e.status, e.message); }\n", { SHLJS_BRUSH: join(base, "none.node") });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^127 brush: the addon of brush is not there/);
});

// Ctrl-C, as a terminal sends it: SIGINT to the process group.
const interrupt = (src, times) => new Promise((resolve) => {
  const child = spawn(process.execPath, [bin, script(src)], { cwd: base, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  let err = "";
  child.stdout.on("data", (b) => { out += b; });
  child.stderr.on("data", (b) => { err += b; });
  // Each Ctrl-C when the line READY has come, and then each second.
  let sent = 0;
  const send = () => {
    if (sent >= times || child.exitCode !== null) return;
    sent++;
    try { process.kill(-child.pid, "SIGINT"); } catch {}
    setTimeout(send, 1000);
  };
  const ready = setInterval(() => {
    if (!out.includes("READY")) return;
    clearInterval(ready);
    setTimeout(send, 300);
  }, 50);
  child.on("close", (code, signal) => {
    clearInterval(ready);
    resolve({ code, signal, out, err });
  });
});

test("brushroom: Ctrl-C stops the text, the shell stays, and Ctrl-C when idle ends ShlJS (PLAN 5.54)", { skip: skip || (windows && "no SIGINT to a process group on Windows") }, async () => {
  const r = await interrupt([
    '$ brushroom f() { local L=inner; echo READY; sleep 5; echo not-here; }; L=outer',
    "try {",
    "  $ brushroom f; echo not-here-either",
    "} catch (e) { console.log(e.status, e.signal, e.message); }",
    '$ brushroom echo "L=$L"',
    "await new Promise((r) => setTimeout(r, 5000));",
    "console.log('not reached');",
    "",
  ].join("\n"), 2);
  assert.equal(r.signal, "SIGINT", r.err);
  assert.deepEqual(r.out.trim().split("\n"), ["READY", "130 SIGINT brushroom: interrupted", "L=outer"], "ERR<<" + r.err + ">>");
});

// The handler of SIGINT may run after brush has seen its child end: a child
// that SIGINT ended counts as Ctrl-C (shima3/shljs#264). No terminal here:
// the child gets its SIGINT from itself, and ShlJS gets none.
test("brushroom: a command that SIGINT ends stops the text (PLAN 5.54, #264)", { skip: skipOld || (windows && "Unix only") }, () => {
  const r = run([
    "try {",
    "  $ brushroom echo before; sh -c 'kill -INT $$'; echo not-here",
    "} catch (e) { console.log(e.status, e.message); }",
    "$ brushroom echo after",
    "",
  ].join("\n"));
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(lines(r), ["before", "130 brushroom: interrupted", "after"]);
});

test("brushroom: a second Ctrl-C ends ShlJS in a loop of built-ins (PLAN 5.54)", { skip: skip || (windows && "no SIGINT to a process group on Windows") }, async () => {
  const r = await interrupt("$ brushroom echo READY; while :; do :; done\n", 2);
  assert.equal(r.code, 130, r.err);
  assert.match(r.err, /brushroom: interrupted twice; ShlJS ends/);
});

// Stage 3: |$, <$ >$ 2>$ and NAME=value, as those of bashroom. On Windows,
// by named pipes (S9, shima3/shljs#256).
const skipIO = skip;

test("brushroom: <$ >$ 2>$ and NAME=value (PLAN 5.54, stage 3)", { skip: skipIO }, () => {
  const r = run([
    'import { DataStream } from "shljs";',
    'let text = "b\\na\\nb\\n", sorted = "", err = Buffer.alloc(0);',
    "$ brushroom sort -u | tr a-z A-Z; S=kept; echo e1 >&2 <$ text >$ sorted 2>$ err",
    "console.log(JSON.stringify([sorted, err.toString(), brush.S]));",
    'const q = "x y";',
    '$ Q=${q} brushroom echo "Q=$Q"; QQ=$Q >$ out',
    "for await (const c of out) process.stdout.write(c);",
    "console.log(brush.Q, brush.QQ, env.Q);",
    "const lines = new DataStream();",
    "$ brushroom printf '%s\\n' 1 2 3 >$ lines &",
    "try { brush.S; } catch (e) { console.log(e.message); }",
    "$ wait",
    "lines.close();",
    "for (const l of lines) console.log('line', l);",
    "try {",
    '  $ brushroom echo out; exit 3 >$ z',
    "} catch (e) { console.log(e.message, e.status); }",
    "",
  ].join("\n"));
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(lines(r), [
    JSON.stringify(["A\nB\n", "e1\n", "kept"]),
    "Q=x y",
    "undefined x y undefined",
    "brush: a brushroom is running; await it first",
    "line 1", "line 2", "line 3",
    "brushroom: exit status 3 3",
  ]);
});

test("brushroom: exec with a redirection lasts to the end of the text only (PLAN 5.54, #270)", { skip: skipOld }, () => {
  // Before, the shell kept the pipe of >$ after exec, and the line did not
  // end: the time limit is for that.
  const src = [
    'let a = "", b = "", c = "", d = "";',
    "$ brushroom exec; echo one >$ a",
    "$ brushroom exec 3>f3.txt; echo two; echo three >&3 >$ b",
    "$ brushroom exec 3>f3b.txt; echo four >&2 2>$ c",
    "$ brushroom exec >out.txt; echo five",
    "$ brushroom echo six",
    "$ brushroom exec 3>&1; echo seven |$ async (input) => { for await (const x of input) d += x; }",
    "console.log(JSON.stringify([a, b, c, d]));",
    "$ brushroom while read -r l; do echo \"f:$l\"; done < f3.txt; while read -r l; do echo \"o:$l\"; done < out.txt",
    "",
  ].join("\n");
  const r = spawnSync(process.execPath, [bin, script(src)], { cwd: base, encoding: "utf8", timeout: 20000 });
  assert.equal(r.status, 0, r.stderr || String(r.error));
  assert.deepEqual(lines(r), ["six", '["one\\n","two\\n","four\\n","seven\\n"]', "f:three", "o:five"]);
});

test("brushroom: |$ f, and f that stops reading or throws (PLAN 5.54, stage 3)", { skip: skipIO }, () => {
  const r = run([
    "$ brushroom sort -u | head -n 2 |$ (input, output) => {",
    '  output.end("c\\nb\\na\\nb\\n");',
    "  for (const c of input) process.stdout.write(c);",
    "}",
    "$ brushroom yes; echo not-here |$ (input) => {",
    "  for (const c of input) { console.log('yes', c.length > 0); break; }",
    "}",
    "try {",
    "  $ brushroom sleep 5; echo not-here |$ () => { throw new Error('f threw'); }",
    "} catch (e) { console.log(e.message); }",
    '$ brushroom echo "after $((1 + 1))" |$ (input) => {',
    "  for (const c of input) process.stdout.write(c);",
    "}",
    "",
  ].join("\n"));
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(lines(r), ["a", "b", "yes true", "f threw", "after 2"]);
});
