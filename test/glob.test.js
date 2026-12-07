// Tests of glob (PLAN 5.29): the pattern words of a script, and the three
// command functions of shljs/glob.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isPattern, matches, unescape } from "../src/pattern.js";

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

test("a part without a wildcard: with case in shljs, by the file system in bash_like (#78)", () => {
  const files = ["sub/README.md", "sub/d/x.md"];
  // Linux and Windows of the CI, and macOS by default: whether the file
  // system ignores case.
  const ignoresCase = process.platform !== "linux";
  const s = run([
    'import command { shljs as glob } from "shljs/glob";',
    "$ glob '*/readme.md' 'SUB/*.md' || echo none",
    "$ glob '*/README.md' 'sub/D/*'",
    "",
  ].join("\n"), files);
  assert.equal(s.stdout, "none\nsub/README.md\n");
  assert.equal(s.stderr, "shljs: glob: no match: */readme.md\nshljs: glob: no match: sub/D/*\nshljs: t.shljs:3: shljs: exit status 1\n");
  const b = run([
    'import command { bash_like as glob } from "shljs/glob";',
    "$ glob '*/readme.md'",
    "",
  ].join("\n"), files);
  assert.equal(b.stdout, ignoresCase ? "sub/readme.md\n" : "*/readme.md\n");
});

test("too long a command line is a ShellError (#78)", () => {
  const r = run([
    'const big = Array.from({ length: 200000 }, (_, i) => "x".repeat(20) + i);',
    "$ echo ${big} || echo caught",
    "$ echo ${big}",
    "",
  ].join("\n"), []);
  assert.equal(r.stdout, "caught\n");
  assert.equal(r.stderr, "shljs: t.shljs:3: echo: the command line is too long; pass the names through a pipe, as $ glob 'build/*.o' | xargs rm\n");
  assert.equal(r.status, 126);
});

// A pattern from / (an absolute path), and names of which one begins the
// other (a.txt before a.txt.bak, by code points in shljs).
// On Windows, the pattern is written as Git Bash writes it, /c/... (REFERENCE
// 16), which no other test covers (S9's review of #96).
test("an absolute pattern, and a name that begins another", () => {
  const r = run([
    'import command { shljs as glob } from "shljs/glob";',
    'import { realpathSync } from "node:fs";',
    // The long form of the folder (not RUNNER~1 on CI): shljs compares the
    // parts with the names of their folders.
    'const cwd = realpathSync.native(process.cwd()).replaceAll("\\\\", "/");',
    'const dir = process.platform === "win32" ? "/" + cwd[0].toLowerCase() + cwd.slice(2) : cwd;',
    '$ glob ${dir + "/a.txt*"} >$ [...n]',
    'console.log(JSON.stringify(n.map((x) => x.slice(dir.length))));',
    "",
  ].join("\n"), ["a.txt.bak", "a.txt", "b.txt"]);
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, '["/a.txt","/a.txt.bak"]\n');
});

test("Windows: a drive is its root (#78)", { skip: process.platform !== "win32" && "only on Windows" }, () => {
  // The long form of the folder of the test (not RUNNER~1), and its drive.
  const dir = realpathSync.native(tmpdir()).replaceAll("\\", "/");
  const drive = dir.slice(0, 2);
  const top = dir.split("/")[1];
  const r = run([
    'import command { shljs as glob } from "shljs/glob";',
    `$ glob ${JSON.stringify(`${drive}/*`)}`,
    "",
  ].join("\n"), []);
  assert.equal(r.stderr, "");
  assert.ok(r.stdout.split("\n").includes(`${drive}/${top}`), r.stdout);
});
