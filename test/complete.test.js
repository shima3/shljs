// Tab in the interactive mode completes a file name as one word (PLAN 5.57).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { brushIsOld, loadBrush } from "../src/brush.js";
import { completeFile } from "../src/repl.js";

const bin = fileURLToPath(new URL("../bin/shljs.js", import.meta.url));
const windows = process.platform === "win32";
const brush = loadBrush();
const skipBrush = brush && !brushIsOld(brush) ? false : "the addon of brush is not there, or too old (npm install --no-save @shima3/shljs-brush)";

const base = realpathSync.native(mkdtempSync(join(tmpdir(), "shljs-complete-")));
test.after(() => rmSync(base, { recursive: true, force: true }));

// Runs f with the working directory at a new folder that has these files
// (a folder with a / at the end).
let count = 0;
const inFolder = (files, f) => {
  const dir = join(base, `d${count++}`);
  mkdirSync(dir);
  for (const name of files) {
    if (name.endsWith("/")) mkdirSync(join(dir, name));
    else writeFileSync(join(dir, name), "");
  }
  const cwd = process.cwd();
  process.chdir(dir);
  try {
    return f(dir);
  } finally {
    process.chdir(cwd);
  }
};

test("Tab gives a name with a blank as one word (PLAN 5.57)", () => {
  inFolder(["my file.txt", "my dir/", "my dir/in it", "it's"], () => {
    const cases = [
      ["cat my", ["my\\ dir/", "my\\ file.txt"], "my"],
      ["cat my\\ f", ["my\\ file.txt"], "my\\ f"],
      ["cat my\\", ["my\\ dir/", "my\\ file.txt"], "my\\"],
      ['cat "my', ['"my dir/', '"my file.txt'], '"my'],
      ['cat "my f', ['"my file.txt'], '"my f'],
      ["cat 'my f", ["'my file.txt"], "'my f"],
      ['cat "my "f', ['"my "file.txt'], '"my "f'],
      ["cat my\\ dir/i", ["my\\ dir/in\\ it"], "my\\ dir/i"],
      ['cat "my dir"/i', ['"my dir"/in\\ it'], '"my dir"/i'],
      ["cat i", ["it\\'s"], "i"],
      ["cat 'i", ["'it'\\''s"], "'i"],
      ["cat 'it'\\''", ["'it'\\''s"], "'it'\\''"],
      // Another word before it, and the ends of words.
      ["cat 'a b' i", ["it\\'s"], "i"],
      ["cat a\\'b i", ["it\\'s"], "i"],
      ["cat <i", ["it\\'s"], "i"],
      ["ls;cat i", ["it\\'s"], "i"],
      // Values: another word is as if they were not there.
      ['cat ${f("}")} `a${x}b` i', ["it\\'s"], "i"],
      ["cat ${x}i", [], "${x}i"],
      ['cat ${read("i', ["it's"], "i"],
      ["cat none", [], "none"],
    ];
    for (const [line, names, word] of cases) assert.deepEqual(completeFile(line), [names, word], line);
  });
});

test("Tab in brush reads $( ), ` ` and values (PLAN 5.57)", () => {
  inFolder(["my file.txt"], () => {
    for (const line of ["cat my", "echo $(cat my", 'echo "$(cat my', "echo `cat my", "(cat my", 'echo "$(ls "a b")" my', "echo ${x:-a b} my", "(ls) ; cat my"]) {
      assert.deepEqual(completeFile(line, true), [["my\\ file.txt"], "my"], line);
    }
    for (const line of ["cat $HOME/my", "cat ${x}my", "cat $(pwd)my", 'cat "$x/my']) assert.deepEqual(completeFile(line, true)[0], [], line);
  });
});

test("Tab escapes a ~ and a # that begin a word, and ~/ in quotes is not the home (PLAN 5.57)", () => {
  inFolder(["~a", "#b"], () => {
    assert.deepEqual(completeFile("cat "), [["\\#b", "\\~a"], ""]);
    assert.deepEqual(completeFile('cat "~'), [['"~a'], '"~']);
    assert.deepEqual(completeFile('cat "~/'), [[], '"~/']);
  });
});

test("Tab does not offer a name with a newline (PLAN 5.57)", { skip: windows && "no such names on Windows" }, () => {
  inFolder(["new\nline", "news"], () => assert.deepEqual(completeFile("cat new"), [["news"], "new"]));
});

// Each name, completed without quotes and in both, is one argument again.
const NAMES = ["a1 b c", "b2$HOME", "c3`x`", "d4'q", "e5&;", "f6(a)[b]{c,d}", "g7!~#", "h8${x}", "i9　日本 語", ...(windows ? [] : ['j"q"', "k\\a\\", "l*?", "m<a>|b", "n\tt"])];
const roundTrip = (mode) => inFolder(NAMES, (dir) => {
  writeFileSync(join(base, "show.mjs"), "console.log(`ARGS ${JSON.stringify(process.argv.slice(2))}`);\n");
  const words = NAMES.flatMap((name) => ["", '"', "'"].map((quote) => {
    const [names] = completeFile(`cat ${quote}${name[0]}`, mode === "--brush");
    assert.equal(names.length, 1, `${quote}${name[0]}`);
    return names[0] + quote;
  }));
  const r = spawnSync(process.execPath, [bin, mode, "--norc"], { cwd: dir, encoding: "utf8", input: `node ../show.mjs ${words.join(" ")}\n` });
  const args = /ARGS (.*)/.exec(r.stdout);
  assert.ok(args, r.stdout + r.stderr);
  assert.deepEqual(JSON.parse(args[1]), NAMES.flatMap((n) => [n, n, n]));
});

test("what Tab gives is one argument in the shell mode (PLAN 5.57)", () => roundTrip("--sh"));
test("what Tab gives is one argument in brush (PLAN 5.57)", { skip: skipBrush }, () => roundTrip("--brush"));
