// bashroom (PLAN 5.44): a real interactive bash, whose working directory and
// environment variables come back to ShlJS, and whose functions and aliases
// come back the next time. The commands are sent on the standard input, as
// no terminal is here; the line editing, Ctrl-C, Ctrl-Z and full-screen
// commands of a terminal are not tested (M1 tried them with expect,
// shima3/shljs#230).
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

test("bashroom takes no arguments, does not go in a pipeline, and is not in the browser runtime (PLAN 5.44)", () => {
  const t = (src, opts = {}) => transpile(src, { file: "t.shljs", ...opts });
  assert.throws(() => t("$ bashroom x"), /bashroom takes no arguments/);
  assert.throws(() => t("$ bashroom | cat"), /the built-in command bashroom cannot be in a pipeline/);
  assert.throws(() => t("$ bashroom > out.txt"), /the built-in command bashroom cannot take redirections/);
  assert.throws(() => t("$ bashroom &"), /the built-in command bashroom cannot run in the background/);
  assert.throws(() => t("$ A=1 bashroom"), /the built-in command bashroom cannot take NAME=value before it/);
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
