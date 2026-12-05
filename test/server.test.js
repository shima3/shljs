// Tests of the server of the browser runtime, a prototype (PLAN 5.24): what
// it answers to the requests of a page. The server is for macOS and Linux
// only (PLAN 5.14).

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serve } from "../src/server.js";

const skip = process.platform === "win32" ? "the server is for macOS and Linux (PLAN 5.14)" : false;

let dir;
let server;
let base;

before(async () => {
  if (skip) return;
  dir = mkdtempSync(join(tmpdir(), "shljs-server-"));
  mkdirSync(join(dir, "web"));
  mkdirSync(join(dir, "data", "sub"), { recursive: true });
  writeFileSync(join(dir, "web", "page.shljs"), "$ printf hi >$ [x]\n");
  writeFileSync(join(dir, "data", "a.txt"), "one\ntwo\nthree\n");
  process.env.SHLJS_SHOWN = "shown";
  server = serve({ web: join(dir, "web"), root: join(dir, "data"), allow: ["printf", "cat", "wc", "sh"], showEnv: ["SHLJS_SHOWN"], takeEnv: ["GREETING"], port: 0 });
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  if (skip) return;
  server.close();
  rmSync(dir, { recursive: true, force: true });
});

// Sends a request to run stages, and gives back the JSON values it answered.
async function runStages(stages, { env = {}, cwd = "/" } = {}) {
  const res = await fetch(`${base}/shljs/run`, { method: "POST", body: JSON.stringify({ file: "t", line: 1, stages, env, cwd }) });
  return (await res.text()).split("\n").filter(Boolean).map((l) => JSON.parse(l));
}
const outs = (xs) => xs.filter((x) => "out" in x).map((x) => x.out);
const endOf = (xs) => xs.at(-1).end;

test("the environment and the directory that a page starts with", { skip }, async () => {
  const x = await (await fetch(`${base}/shljs/env`)).json();
  assert.deepEqual(x, { env: { SHLJS_SHOWN: "shown" }, cwd: "/" });
});

test("a pipeline, its output and its status", { skip }, async () => {
  const xs = await runStages([{ words: ["cat", "a.txt"] }, { words: ["wc", "-l"] }]);
  assert.deepEqual(outs(xs).map((l) => l.trim()), ["3"]);
  assert.deepEqual(endOf(xs), { status: 0 });
});

test("a failure gives the statuses and the standard error", { skip }, async () => {
  const xs = await runStages([{ words: ["sh", "-c", "echo oops >&2; exit 3"] }, { words: ["cat"] }]);
  assert.deepEqual(xs.filter((x) => "err" in x), [{ err: "oops" }]);
  const end = endOf(xs);
  assert.equal(end.status, 3);
  assert.deepEqual(end.statuses, [3, 0]);
});

test("a file redirection in root, the directory and the variables of the page", { skip }, async () => {
  let xs = await runStages([{ words: ["printf", "%s\\n", "added"], redirs: [{ fd: 1, op: ">>", target: "a.txt" }] }]);
  assert.deepEqual(endOf(xs), { status: 0 });
  assert.equal(readFileSync(join(dir, "data", "a.txt"), "utf8"), "one\ntwo\nthree\nadded\n");
  xs = await runStages([{ words: ["sh", "-c", 'echo "$GREETING $(basename "$PWD")"'] }], { env: { GREETING: "hello" }, cwd: "/sub" });
  assert.deepEqual(outs(xs), ["hello sub"]);
  // ".." does not go out of root: "/" is root, as in a chroot.
  xs = await runStages([{ words: ["cat"], redirs: [{ fd: 0, op: "<", target: "../../a.txt" }] }], { cwd: "/sub" });
  assert.equal(outs(xs).length, 4);
});

test("the server refuses what it does not allow", { skip }, async () => {
  const denied = async (stages, opts) => endOf(await runStages(stages, opts)).denied;
  assert.match(await denied([{ words: ["rm", "a.txt"] }]), /rm: the server does not run this command/);
  assert.match(await denied([{ words: ["printf", "x"] }], { env: { PATH: "/tmp" } }), /does not take the environment variable PATH/);
  assert.match(await denied([{ words: ["printf", "x"] }], { cwd: "/nowhere" }), /no such directory/);
  assert.match(await denied([{ words: ["printf", "x"], redirs: [{ fd: 1, op: ">", target: { not: "a string" } }] }]), /does not let a command use this file/);
});

test("cd asks the server whether the directory is there", { skip }, async () => {
  const cd = async (cwd, to) => (await fetch(`${base}/shljs/cd`, { method: "POST", body: JSON.stringify({ cwd, dir: to }) })).json();
  assert.deepEqual(await cd("/", "sub"), { cwd: "/sub" });
  assert.deepEqual(await cd("/sub", ".."), { cwd: "/" });
  assert.deepEqual(await cd("/", "none"), { error: "No such file or directory" });
  assert.deepEqual(await cd("/", "a.txt"), { error: "Not a directory" });
});

test("a .shljs page is transpiled for the browser runtime", { skip }, async () => {
  const js = await (await fetch(`${base}/page.shljs`)).text();
  assert.match(js, /from "\/shljs\/runtime\.js"/);
  assert.match(js, /__shljs\.capture\(/);
  const runtime = await fetch(`${base}/shljs/runtime.js`);
  assert.equal(runtime.status, 200);
  assert.equal((await fetch(`${base}/../data/a.txt`)).status, 404);
});
