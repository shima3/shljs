// `~` at the start of a word is the home (PLAN 5.43): where it is expanded
// and where not, with glob, redirections, NAME=, cd, the forms of HOME on
// Windows, the browser runtime and the completion of the interactive mode.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { transpile } from "../src/transpile.js";
import { completeFile } from "../src/repl.js";

const bin = fileURLToPath(new URL("../bin/shljs.js", import.meta.url));
const windows = process.platform === "win32";
const slashes = (p) => (windows ? p.replaceAll("\\", "/") : p);

// A home whose name has a [ (a wildcard of glob), with two .txt files.
const base = realpathSync.native(mkdtempSync(join(tmpdir(), "shljs-tilde-")));
const homeDir = join(base, "h[1]");
mkdirSync(homeDir);
writeFileSync(join(homeDir, "a.txt"), "");
writeFileSync(join(homeDir, "b.txt"), "");
test.after(() => rmSync(base, { recursive: true, force: true }));

// Runs src as a script with the environment env (HOME as given; none if
// HOME is null).
const runWith = (src, home) => {
  const file = join(base, "t.shljs");
  writeFileSync(file, src);
  const env = { ...process.env };
  if (home === null) delete env.HOME;
  else env.HOME = home;
  return spawnSync(process.execPath, [bin, file], { cwd: base, encoding: "utf8", env });
};

test("~ at the start of a word is the home, and stays elsewhere (PLAN 5.43)", () => {
  const h = slashes(homeDir);
  const r = runWith([
    'import command { shljs as glob } from "shljs/glob";',
    "$ echo ~ ~/x",
    `$ echo "~" '~/q' \\~ a~b ~+ ~user x=~/y --p=~/z`,
    "$ printf '%s\\n' ~/*.txt",
    "$ echo out > ~/out.txt",
    "$ cat ~/out.txt",
    `$ A=~/a PATH2=~/c:~/d ${JSON.stringify(process.execPath)} -e "console.log(process.env.A, process.env.PATH2)"`,
    "$ export B=~/b",
    "console.log(env.B);",
    "$ cd ~",
    'console.log(process.cwd().replaceAll("\\\\", "/"));',
    "",
  ].join("\n"), homeDir);
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, [
    `${h} ${h}/x`,
    "~ ~/q ~ a~b ~+ ~user x=~/y --p=~/z",
    `${h}/a.txt`, `${h}/b.txt`,
    "out",
    `${h}/a ${h}/c:~/d`,
    `${h}/b`,
    h,
    "",
  ].join("\n"));
  assert.equal(r.status, 0);
});

test("~ is HOME, or os.homedir() without it (PLAN 5.43)", () => {
  const env = { ...process.env };
  delete env.HOME;
  const expected = spawnSync(process.execPath, ["-e", "console.log(require('node:os').homedir())"], { encoding: "utf8", env }).stdout.trim();
  const r = runWith("$ echo ~\n", null);
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, `${slashes(expected)}\n`);
});

test("Windows: ~ is C:/Users/... from either form of HOME (PLAN 5.43)", { skip: !windows && "only on Windows" }, () => {
  assert.equal(runWith("$ echo ~/x\n", "/c/Users/x").stdout, "C:/Users/x/x\n");
  assert.equal(runWith("$ echo ~/x\n", "C:\\Users\\x").stdout, "C:/Users/x/x\n");
});

test("~ in the transpiled code, and in the browser runtime (PLAN 5.43)", () => {
  const homes = (src) => (transpile(src, { file: "t.shljs", runtimeUrl: "rt" }).match(/__shljs\.home\(\)/g) ?? []).length;
  assert.equal(homes("$ ls ~ ~/x >~/log"), 3);
  assert.equal(homes("$ ~/bin/tool"), 1);
  assert.equal(homes("$ X=~/a Y=~ cmd"), 2);
  assert.equal(homes("$ export Y=~/b"), 1);
  assert.equal(homes('$ ls "~" \\~ a~b ~x ~+ x=~/y alias z=~/z'), 0);
  assert.throws(() => transpile("$ ls ~/x", { file: "t.shljs", runtimeUrl: "rt", browser: true }), /~ is not made in the browser runtime/);
});

test("the interactive mode completes ~/ in the home (PLAN 5.43)", () => {
  const saved = process.env.HOME;
  process.env.HOME = homeDir;
  try {
    assert.deepEqual(completeFile("$ ls ~/a"), [["~/a.txt"], "~/a"]);
    assert.deepEqual(completeFile("$ cat ~/b").at(0), ["~/b.txt"]);
    assert.deepEqual(completeFile("$ ls ~"), [["~/"], "~"]);
  } finally {
    if (saved === undefined) delete process.env.HOME;
    else process.env.HOME = saved;
  }
});
