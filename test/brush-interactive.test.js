// shljs --brush (PLAN 5.54): the interactive mode with brush in place of the
// shell mode. The lines are given by a pipe; the tests that need the addon
// are skipped when it is not built.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { brushIsOld, loadBrush } from "../src/brush.js";
import { completeBrush } from "../src/repl.js";
import { brushLine } from "../src/runtime.js";

const bin = fileURLToPath(new URL("../bin/shljs.js", import.meta.url));
const brush = loadBrush();
const skip = brush && !brushIsOld(brush) ? false : "the addon of brush is not built, or too old (npm run build-brush)";

const base = realpathSync.native(mkdtempSync(join(tmpdir(), "shljs-brush-i-")));
mkdirSync(join(base, "sub"));
test.after(() => rmSync(base, { recursive: true, force: true }));

const shljs = (input, args = ["--brush", "--norc"], env = {}) =>
  spawnSync(process.execPath, [bin, ...args], { cwd: base, input, encoding: "utf8", env: { ...process.env, ...env } });
// The output without the prompts.
const out = (r) => r.stdout.replace(/(brush\$ |> |\| )/g, "").trim().split(/\r?\n/);

test("--brush: lines go to brush, and what they set stays (PLAN 5.54)", { skip }, () => {
  const r = shljs([
    'X=one; f() { echo "f:$1"; }',
    'echo "$X"; f a',
    "if true; then",
    "  echo in-if",
    "fi",
    "cat <<EOF",
    "hd $X",
    "EOF",
    "echo a \\",
    "  b",
    "echo p |",
    "  tr p q",
    "true &&",
    "  echo and",
    "false",
    "echo after",
    "",
  ].join("\n"));
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(out(r), ["one", "f:a", "in-if", "hd one", "a b", "q", "and", "after"]);
  assert.match(r.stderr, /^shljs: brushroom: exit status 1$/m);
});

test("--brush: $ switches to JavaScript, which sees brush.NAME, and cd stays (PLAN 5.54)", { skip }, () => {
  // A PWD in the environment, as Git Bash gives one: cd stays all the same
  // (S9's review of shima3/shljs#268).
  const r = shljs(["cd sub", "Y=two", "$", "process.cwd()", "brush.Y", 'brush.Z = ["p", "q"]', "$", 'echo "${Z[1]}"; pwd', ""].join("\n"), undefined, { PWD: base });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(out(r), [`'${join(base, "sub").replace(/\\/g, "\\\\")}'`, "'two'", "[ 'p', 'q' ]", "q", join(base, "sub")]);
});

test("--brush: PWD and OLDPWD stay to the next line, and cd - works (PLAN 5.54)", { skip }, () => {
  // On Windows, cd does not set them in the environment of ShlJS (5.21), and
  // a PWD there, as Git Bash gives one, was what the next line saw (S9's
  // review of shima3/shljs#268).
  const r = shljs(["cd sub", 'echo "P=$PWD"', "cd ..", "cd -", 'echo "O=$OLDPWD"', ""].join("\n"), undefined, { PWD: base });
  assert.equal(r.status, 0, r.stderr);
  const sub = join(base, "sub");
  assert.deepEqual(out(r), [`P=${sub}`, sub, `O=${base}`]);
});

test("--brush: <$ x, >$ x and 2>$ x at the end of a line, as of $ brushroom (PLAN 5.54, 11)", { skip }, () => {
  const js = (e) => ["$", `console.log(JSON.stringify(${e}))`, "$"];
  const r = shljs([
    "$", 'let a = "", b = "", e = "", h = "", i = "q\\np\\n"', "$",
    "V=1; echo one >$ a", ...js("a"),
    "{ echo out; echo err >&2; } 2>$ e >$ a # >$ c", ...js("[a, e, brush.V]"),
    "sort <$ i | tr p P", // in the middle: an error
    "sort <$ i >$ b", ...js("b"),
    "if true; then", "  echo in-if", "fi >$ b", ...js("b"),
    "cat <<EOF >$ h", "body >$ y 日本", "EOF", ...js("h"),
    // Not declared: a Readable, of the whole output; a later line sees it.
    "echo new >$ n", "$", "for await (const c of n) console.log(String(c))", "$",
    "echo s >$ s &", "$", "for await (const c of s) console.log(String(c))", "$",
    "cd sub >$ a", "pwd",
    "",
  ].join("\n"));
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(out(r).filter((l) => l !== ""), [
    '"one\\n"', '["out\\n","err\\n","1"]', '"p\\nq\\n"', '"in-if\\n"', '"body >$ y 日本\\n"', "new", "s", join(base, "sub"),
  ]);
  assert.match(r.stderr, /^shljs: brush: <\$, >\$ and 2>\$ can be written only at the end/m);
});

test("--brush: >$ x elsewhere is an error, which runs nothing, or text (PLAN 5.54, 11)", { skip }, () => {
  const r = shljs(["echo a >$ x | cat", "echo b >$ x; echo c", "echo d >$", "echo e 3>$ x", "echo f >$ x y", "echo '>$ x' $(echo '>$ y') # >$ z", "echo g > '$'; cat '$'; rm '$'", ""].join("\n"));
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(out(r), [">$ x >$ y", "g"]);
  assert.equal(r.stderr.match(/^shljs: brush: <\$, >\$ and 2>\$ can be written only/gm)?.length, 5, r.stderr);
  assert.ok(!existsSync(join(base, "$")));
});

test("--brush: a failure and exit on a line with >$ x (PLAN 5.54, 11)", { skip }, () => {
  const r = shljs(["$", 'let x = "";  const k = "";', "$", "echo a >$ k", "echo a >$ x &", "false >$ x", "echo still", "exit 3 >$ x", "echo never", ""].join("\n"));
  assert.equal(r.status, 3, r.stderr);
  assert.deepEqual(out(r), ["still"]);
  // One line each, without a stack.
  assert.match(r.stderr, /^shljs: brushroom: k is a constant; >\$ replaces a string/m);
  assert.match(r.stderr, /^shljs: brushroom: >\$ with a string or a Buffer cannot be on a line with &/m);
  assert.doesNotMatch(r.stderr, /^ +at /m);
  assert.match(r.stderr, /^shljs: brushroom: exit status 1$/m);
});

test("--brush: exit ends ShlJS, but not in a subshell (PLAN 5.54)", { skip }, () => {
  let r = shljs("( exit 3 )\necho still\nf() { exit 4; }; f\necho never\n");
  assert.equal(r.status, 4, r.stderr);
  assert.deepEqual(out(r), ["still"]);
  assert.match(r.stderr, /brushroom: exit status 3/);
  r = shljs("false\nexit\n");
  assert.equal(r.status, 1, r.stderr);
  r = shljs("echo a\n");
  assert.equal(r.status, 0, r.stderr);
});

test("--brush: the addon tells a text that goes on (PLAN 5.54)", { skip }, () => {
  const goesOn = ["if true; then", 'echo "a', "cat <<EOF\nx", "echo a \\", "echo a \\\n", "echo a |", "true &&", "f() {", "echo $(ls", "cat <<"];
  for (const t of goesOn) assert.equal(brush.incomplete(t), true, t);
  const whole = ["echo a", "cat <<EOF\nx\nEOF\n", "echo a \\\\", "echo )", "for i in 1; do :; done\n"];
  for (const t of whole) assert.equal(brush.incomplete(t), false, t);
});

test("--brush: not with --sh, and an error without the addon (PLAN 5.54)", () => {
  let r = shljs("", ["--brush", "--sh"]);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /usage: .*\n.*shljs \[--sh \| --brush\] \[--norc\]/);
  r = shljs("", ["--brush"], { SHLJS_BRUSH: join(base, "none.node") });
  assert.equal(r.status, 127);
  assert.match(r.stderr, /^shljs: --brush: the addon of brush is not there: install @shima3\/shljs-brush/);
});

// A clone in base with addons in JavaScript in place of the native ones:
// only which one is loaded is tested, so it needs no addon.
test("the addon of the clone comes before the package, and --brush says when it is old (PLAN 5.54)", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const clone = join(base, "clone");
  for (const f of ["package.json", "bin", "src", "lib", "node_modules/acorn"]) cpSync(join(root, f), join(clone, f), { recursive: true });
  const addon = (dir, file, code) => {
    mkdirSync(join(clone, dir), { recursive: true });
    writeFileSync(join(clone, dir, file), code);
  };
  const env = { ...process.env };
  delete env.SHLJS_BRUSH;
  const node = (...args) => spawnSync(process.execPath, args, { cwd: clone, input: "", encoding: "utf8", env });
  const loaded = () => node("--input-type=module", "-e", 'import { loadBrush } from "./src/brush.js"; console.log(loadBrush()?.from ?? "none");');
  assert.equal(loaded().stdout.trim(), "none");
  addon("node_modules/@shima3/shljs-brush", "index.js", 'exports.from = "npm"; exports.start = () => {};');
  assert.equal(loaded().stdout.trim(), "npm");
  const r = node("bin/shljs.js", "--brush", "--norc");
  assert.equal(r.status, 127);
  assert.match(r.stderr, /^shljs: --brush: the addon of brush is too old: run npm run build-brush .*\n$/);
  addon("brush", "index.cjs", 'exports.from = "clone";');
  assert.equal(loaded().stdout.trim(), "clone");

  // brush/index.cjs: what cargo built comes before the package of the OS.
  // The file is not a library, so that loading it is an error of dlopen.
  cpSync(join(root, "brush/index.cjs"), join(clone, "brush/index.cjs"));
  assert.equal(loaded().stdout.trim(), "npm");
  const lib = { darwin: "libshljs_brush.dylib", win32: "shljs_brush.dll" }[process.platform] ?? "libshljs_brush.so";
  addon("brush/target/release", lib, "not a library");
  assert.match(loaded().stderr, /ERR_DLOPEN_FAILED/);
});

const skipTab = skip || (brush.commandWord ? false : "the addon of brush has no commandWord (npm run build-brush)");
test("--brush: Tab knows where the name of a command is (PLAN 5.54, 12)", { skip: skipTab }, () => {
  const at = ["gi", "ls | gi", "ls|gi", "a && gi", "a; gi", "a & gi", "if gi", "if x; then gi", "X=1 Y+=2 gi", "> f gi", "(gi", "{ gi", "! gi", "case x in a) gi", "f() { gi", "a\ngi", "日本 | gi"];
  for (const t of at) assert.equal(brush.commandWord(t), "gi", t);
  const not = ["", "gi ", "ls gi", "ls > gi", "ls 2>&1 gi", "for x in gi", "./gi", "g$x", "'gi'", 'echo "a; gi', "echo $(gi", "# gi", "cat <<E\ngi"];
  for (const t of not) assert.equal(brush.commandWord(t), null, t);
});

test("--brush: Tab completes names of commands, else of files (PLAN 5.54, 12)", { skip: skipTab }, async () => {
  const win = process.platform === "win32";
  const dir = join(base, "tab");
  mkdirSync(join(dir, "tabq-dir"), { recursive: true });
  writeFileSync(join(dir, "tabq-text"), "", { mode: 0o644 });
  writeFileSync(join(dir, win ? "TABQ-Run.EXE" : "tabq-run"), "", { mode: 0o755 });
  writeFileSync(join(dir, win ? "[.exe" : "["), "", { mode: 0o755 });
  writeFileSync(join(dir, win ? "tabr run.exe" : "tabr run"), "", { mode: 0o755 });
  const { PATH } = process.env;
  const cwd = process.cwd();
  try {
    process.env.PATH = `${dir}${delimiter}${join(base, "none")}${delimiter}${PATH}`;
    assert.deepEqual(completeBrush(brush, "ls | tabq"), [["tabq-run"], "tabq"]);
    await brushLine("tabq_f() { :; }; alias tabq_a=ls");
    assert.deepEqual(completeBrush(brush, "tabq"), [["tabq-run", "tabq_a", "tabq_f"], "tabq"]);
    assert.deepEqual(completeBrush(brush, "mapfi"), [["mapfile"], "mapfi"]);
    // Names with characters that need a \ (PLAN 5.57): not in what is typed.
    assert.deepEqual(completeBrush(brush, "if ["), [["[", "[["], "["]);
    assert.deepEqual(completeBrush(brush, "tabr"), [["tabr\\ run"], "tabr"]);
    process.chdir(base);
    assert.deepEqual(completeBrush(brush, "ls ta"), [["tab/"], "ta"]);
    // No command of this name: a file, as before. So with an older addon.
    process.env.PATH = join(base, "none");
    assert.deepEqual(completeBrush(brush, "tabq"), [["tabq_a", "tabq_f"], "tabq"]);
    process.chdir(dir);
    assert.deepEqual(completeBrush(brush, "tabq-"), [["tabq-dir/", ...(win ? [] : ["tabq-run"]), "tabq-text"], "tabq-"]);
    assert.deepEqual(completeBrush({}, "tabq-d"), [["tabq-dir/"], "tabq-d"]);
    // While a text runs, the shell cannot answer, and Tab does not wait.
    process.env.PATH = `${dir}${delimiter}${PATH}`;
    const running = brushLine("sleep 0.5");
    const start = performance.now();
    assert.deepEqual(completeBrush(brush, "tabq"), [["tabq-run"], "tabq"]);
    assert.ok(performance.now() - start < 400);
    await running;
  } finally {
    process.env.PATH = PATH;
    process.chdir(cwd);
  }
});
