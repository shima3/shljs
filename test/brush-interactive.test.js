// shljs --brush (PLAN 5.54): the interactive mode with brush in place of the
// shell mode. The lines are given by a pipe; the tests that need the addon
// are skipped when it is not built.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadBrush } from "../src/brush.js";

const bin = fileURLToPath(new URL("../bin/shljs.js", import.meta.url));
const brush = loadBrush();
const skip = brush ? false : "the addon of brush is not built (npm run build-brush)";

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
