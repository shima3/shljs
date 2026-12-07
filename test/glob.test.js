// Tests of glob (PLAN 5.29): the pattern words of a script, and the three
// command functions of shljs/glob.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isPattern, matches, unescape } from "../src/glob.js";

const bin = fileURLToPath(new URL("../bin/shljs.js", import.meta.url));

// Runs a script in a new folder that has files.
function run(script, files = ["a.txt", "b.txt", "C.txt", ".h.txt", "src/x.js", "src/y.js", "src/d/z.js", "my f.txt", "out.log"]) {
  const dir = mkdtempSync(join(tmpdir(), "shljs-glob-"));
  try {
    for (const f of files) {
      mkdirSync(join(dir, f, ".."), { recursive: true });
      writeFileSync(join(dir, f), "");
    }
    writeFileSync(join(dir, "t.shljs"), script);
    return spawnSync(process.execPath, [bin, "t.shljs"], { cwd: dir, encoding: "utf8" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("matching", () => {
  assert.ok(matches("*.txt", "a.txt"));
  assert.ok(!matches("*.txt", "a.txt.bak"));
  assert.ok(matches("?[a-c][!x][^y]", "zbzz"));
  assert.ok(!matches("[!z]", "z"));
  assert.ok(matches("a\\*", "a*"));
  assert.ok(!matches("a\\*", "ab"));
  assert.ok(matches("[]]", "]"));
  assert.ok(matches("*a*a*a*a*a*b", "aaaaaaaaaaaaaaaaaaaab"));
  assert.ok(!matches("*a*a*a*a*a*b", "aaaaaaaaaaaaaaaaaaaaaaaa"));
  assert.ok(isPattern("[ab]") && !isPattern("[") && !isPattern("\\*") && !isPattern("a[b"));
  assert.equal(unescape("a\\*b\\\\"), "a*b\\");
});

test("bash_like", () => {
  const r = run([
    'import command { bash_like as glob } from "shljs/glob";',
    "$ printf '<%s>' *.txt; echo",
    "$ printf '<%s>' src/*.js src/*/ .*; echo",
    "$ printf '<%s>' \"my\"* *.none [ab].txt; echo",
    // (A name with * cannot be made on Windows: out.log is there.)
    "$ printf hi > *.log",
    "$ cat < o*",
    "$ echo",
    "$ glob 'src/*' >$ [...n]",
    "console.log(n.join())",
    "",
  ].join("\n"));
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, [
    "<a.txt><b.txt><C.txt><my f.txt>",
    "<src/x.js><src/y.js><src/d/><.h.txt>",
    "<my f.txt><*.none><a.txt><b.txt>",
    "hi",
    "src/d,src/x.js,src/y.js",
    "",
  ].join("\n"));
});

test("zsh_like and shljs", () => {
  const r = run([
    'import command { zsh_like as glob } from "shljs/glob";',
    "$ printf '<%s>' src/**/*.js; echo",
    "$ printf '<%s>' *.none || echo caught",
    "$ cat < *.txt",
    "",
  ].join("\n"));
  assert.equal(r.stdout, "<src/d/z.js><src/x.js><src/y.js>\ncaught\n");
  assert.equal(r.stderr, "shljs: glob: no matches found: *.none\nshljs: t.shljs:4: *.txt: ambiguous redirect\n");
  assert.equal(r.status, 1);
  const s = run([
    'import command { shljs as glob } from "shljs/glob";',
    "function$ f(args) { console.log(JSON.stringify(args)); }",
    "$ f *.txt src/*",
    "$ f *.none",
    "",
  ].join("\n"));
  assert.equal(s.stdout, '["C.txt","a.txt","b.txt","my f.txt","src/d","src/x.js","src/y.js"]\n');
  assert.equal(s.stderr, "shljs: glob: no match: *.none\nshljs: t.shljs:4: glob *.none: exit status 1\n");
  assert.equal(s.status, 1);
});

test("a glob of one's own, and the working directory of a stage", () => {
  const r = run([
    'import { cwd } from "shljs";',
    "function$ glob(args, input, output) {",
    '  output.put(`${args[0]} in ${cwd().endsWith("src")}`);',
    "}",
    "function$ inSrc(args, input, output) {",
    "  $ cd src",
    "  $ printf '<%s>' \"a* b\"?",
    "}",
    "$ printf x | inSrc",
    "$ echo",
    "$ printf '<%s>' *",
    "$ echo",
    "",
  ].join("\n"));
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, "<a\\* b? in true>\n<* in false>\n");
});
