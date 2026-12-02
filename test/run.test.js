// Tests that run scripts with bin/shljs.js.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const bin = fileURLToPath(new URL("../bin/shljs.js", import.meta.url));
const cwd = fileURLToPath(new URL("./scripts/", import.meta.url));
const run = (...args) => spawnSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8" });

test("arguments", () => {
  const r = run("args.shljs", "p q", "r");
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, "[hello]\n[world]\n[a  b]\n[c\"d]\n[x y]\n[2]\n[t-world]\n[p q]\n[r]\nfirst word\n");
  assert.equal(r.status, 0);
});

test("exit status, signals, a missing command, imports and functions", () => {
  const r = run("status.shljs");
  assert.equal(r.stdout, [
    "lib loaded",
    'true 3 null 3 ["sh","-c","exit 3"]',
    "143 SIGTERM",
    "127 no-such-command-shljs: command not found",
    "in f 1",
    "",
  ].join("\n"));
  assert.equal(r.stderr, "shljs: status.shljs:26: false: exit status 1\n");
  assert.equal(r.status, 1);
});

test("a first word that is not a string", () => {
  const r = run("badfirst.shljs");
  assert.match(r.stderr, /badfirst\.shljs:1: the command \$\{\.\.\.\} is a number/);
  assert.equal(r.status, 1);
});

test("a transpile error", () => {
  const r = run("badline.shljs");
  assert.equal(r.stderr, "shljs: badline.shljs:2: a command line cannot be the body of a control statement without braces; put it in a block { ... }\n");
  assert.equal(r.status, 2);
});

test("--emit", () => {
  const r = run("--emit", "badfirst.shljs");
  assert.match(r.stdout, /await __shljs\.run\(__shljs_file, 1, \[__shljs\.v\(\(42\)\), "x"\], \[\]\);/);
  assert.equal(r.status, 0);
});

test("redirections and data streams", () => {
  const r = run("redirect.shljs");
  for (const f of ["out.tmp", "err.tmp"]) rmSync(new URL(`./scripts/${f}`, import.meta.url), { force: true });
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, [
    "got a", "got b", "got c",
    '["x","y"]',
    "P", "1", "OBJ",
    "TO-FILE", "MORE",
    "S1", "S2",
    "merged err", "merged out",
    '["one","two"]',
    "f partial", "caught 4 line 36",
    "stopped after 3",
    "out", "ERR",
    "1 no-such-file.tmp: No such file or directory",
    "TypeError", "TypeError",
    "'>' needs a file name or a data stream, not a number",
    "",
  ].join("\n"));
  assert.equal(r.status, 0);
});
