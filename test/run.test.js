// Tests that run scripts with bin/shljs.js.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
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

test("function$ expressions (PLAN 5.23)", () => {
  const r = run("fnexpr.shljs");
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, ["A", "B", "> c", "xy", "two p,q", "status 3", "ALIAS", "up", ""].join("\n"));
  assert.equal(r.status, 0);
});

test("command arrow functions (PLAN 5.32)", () => {
  const r = run("arrow.shljs");
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, ["A", "B", "up", "xy", "low", "> c", '""', "zero", "2", ""].join("\n"));
  assert.equal(r.status, 0);
});

test("export function$ (PLAN 5.31)", () => {
  const r = run("exportuse.shljs");
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, "HI\nHI\n");
});

test("a first word that is not a string", () => {
  const r = run("badfirst.shljs");
  assert.match(r.stderr, /badfirst\.shljs:1: the command \$\{\.\.\.\} is a number/);
  assert.equal(r.status, 1);
});

test("a command line as the body of a control statement (PLAN 5.13)", () => {
  const r = run("body.shljs");
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, [
    "for a", "for b", "if", "else", "while 1", "while 2", "do", "after",
    "n x", "$ 5", "in f", "status 3", "",
  ].join("\n"));
  assert.equal(r.status, 0);
});

test("a transpile error", () => {
  const r = run("badline.shljs");
  assert.equal(r.stderr, "shljs: badline.shljs:2: a command line begins its own line, or follows if (...), else, while (...), do or for (...)\n");
  assert.equal(r.status, 2);
});

test("--emit", () => {
  const r = run("--emit", "badfirst.shljs");
  assert.match(r.stdout, /await __shljs\.run\(__shljs_file, 1, \[__shljs\.v\(\(42\)\), "x"\], \[\]\);/);
  // Without the source map (PLAN 5.34).
  assert.doesNotMatch(r.stdout, /sourceMappingURL/);
  assert.equal(r.status, 0);
});

// The source maps (PLAN 5.34): the places of an exception are those of the
// .shljs files, the script and one that it imports, also inside a ${...}
// (S9's review of #94); on Windows too, where the source is file:///C:/...
test("an exception points into the .shljs files (PLAN 5.34)", () => {
  const r = run("sourcemap.shljs");
  assert.equal(r.stdout, "start\n");
  // The line of the throw, its column, and the line shown under the place.
  assert.match(r.stderr, /sourcemap-lib\.shljs:3\r?\n {2}return x\.y;\r?\n {11}\^/);
  assert.match(r.stderr, /at y \(.*sourcemap-lib\.shljs:3:12\)/);
  assert.match(r.stderr, /sourcemap\.shljs:4:13\)/);
  assert.notEqual(r.status, 0);
});

test("--version (PLAN 5.17)", () => {
  const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const r = run("--version");
  assert.equal(r.stdout, `shljs ${version}\n`);
  assert.equal(r.stderr, "");
  assert.equal(r.status, 0);
  assert.equal(run("--version", "x").status, 2);
  // A script gets the same from "shljs" (PLAN 5.39).
  const s = run("version.shljs");
  assert.equal(s.stderr, "");
  assert.equal(s.stdout, `${version}\n`);
  assert.equal(s.status, 0);
});

test(">$ [pattern] and >$ name wait (PLAN 5.11)", () => {
  const r = run("destructure.shljs");
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, [
    '["3"]', '["a","c",["d"]]', '["a","b","undefined"]', '[["a","b"]]', '["p"]', '["h"]',
    "k=7",
    '["kept"]',
    '["caught",4,"partial"]', '["count","0"]',
    '["0","1"]', '[{"i":0},{"i":1}]',
    '["b2"]',
    '[true,["w1","w2"]]',
    "",
  ].join("\n"));
  assert.equal(r.status, 0);
});

test("NAME=value before a command (PLAN 5.12)", () => {
  const r = run("command-env.shljs");
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, [
    '["1","x y","2","d2"]', "undefined", '""',
    '["p",null,null,null] q',
    "SHLJS_A=w",
    '[null,null,"mine",null]', '[null,null,"exported",null]',
    "TypeError NAME=value works only for an external command; f is a command function",
    "",
  ].join("\n"));
  assert.equal(r.status, 0);
});

test("env is process.env", () => {
  const r = run("env.shljs");
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, "from-env\nfrom-env\nfrom-export true\nmine\n");
  assert.equal(r.status, 0);
});

test("env in the interactive mode", () => {
  const r = repl('env.SHLJS_G = "g"\n$ ${process.execPath} -e "console.log(process.env.SHLJS_G)"\n');
  assert.equal(r.stdout, "> 'g'\n> g\n> ");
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
    "caught 4 line 40", "f partial",
    "stopped after 3",
    "out", "ERR",
    "1 no-such-file.tmp: No such file or directory",
    "TypeError", "TypeError",
    "'>' needs a file name, a data stream or a writable stream, not a number",
    "",
  ].join("\n"));
  assert.equal(r.status, 0);
});

test("a command whose data stream loses its reader does not fail (PLAN 5.48)", () => {
  const r = run("readerstop.shljs");
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, ["out 3", "err 3", "pipe 3", "caught 3", ""].join("\n"));
  assert.equal(r.status, 0);
});

test("for ... of at the top level reads data streams and Readables (PLAN 5.50)", () => {
  const r = run("forof.shljs");
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, [
    "line a", "line b", "chunk x", "promise true", "labeled 2 3",
    "e 1", "e 2", "writer ReaderStopped",
    "a number is not iterable", "async p,q", "",
  ].join("\n"));
  assert.equal(r.status, 0);
});

test("the interactive mode: for ... of reads a data stream (PLAN 5.50)", () => {
  const r = repl("echo 1 >$ out\n$\nfor (const l of out) console.log(l)\n", "--sh");
  assert.equal(r.stdout, "$ $ > 1\n> ");
});

test("Node.js streams given to < and > (PLAN 5.36)", () => {
  const r = run("streams.shljs");
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, [
    "[97,0,98,13,10,255] false",
    "588895",
    '"x\\n2\\n"',
    "6",
    "[p]", "[qr]",
    '"a\\nb\\n"',
    "TypeError '>>' cannot write to a writable stream; '>' sends the standard output to it",
    "TypeError '2>' cannot write to a writable stream; '>' sends the standard output to it",
    "yes stopped true",
    "sleep stopped true",
    "failed 3",
    "response stopped true false",
    "",
  ].join("\n"));
  assert.equal(r.status, 0);
});

test("a FIFO given to > or < does not stop Node.js (PLAN 5.36)", { skip: process.platform === "win32" }, () => {
  const r = run("fifo.shljs");
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, ["> runs on true", '"one\\ntwo\\n"', "< runs on true", "3", ""].join("\n"));
  assert.equal(r.status, 0);
});

test("a bare word joined with ${...} is one word (PLAN 5.36)", () => {
  const r = run("joined.shljs");
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, [
    '["png:x y","--output=o*.txt","x y/x.txt","a2b2c","qrs","tuo*.txt"]',
    "[png:x y]", "[x y/x.txt]",
    '["joined.tmp/a.txt","joined.tmp/b.txt"]',
    '["joined.tmp/*.txt","*.txt"]',
    '["./joined.tmp/a.txt","./joined.tmp/b.txt"]',
    "x2", "2y",
    'TypeError a${x}b: a value joined with text in a word cannot be an array; join it (${a.join(" ")}), or give it as a word of its own',
    "TypeError a${x}b: a value joined with text in a word cannot be a promise; write ${await ...}",
    "",
  ].join("\n"));
  assert.equal(r.status, 0);
});

test("pipelines and command functions", () => {
  const r = spawnSync(process.execPath, [bin, "pipe.shljs"], { cwd, encoding: "utf8", input: "in1\nin2\nin3\n" });
  rmSync(new URL("./scripts/out.tmp", import.meta.url), { force: true });
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, [
    "E:early",
    "A", "B",
    "T:a", "T:b",
    'number 1', 'number 2', 'number 3',
    "1", "2",
    'object [1,2]', 'object {"k":"v"}', 'object null',
    'number 0', 'number 1', 'number 2',
    "0", "1",
    "y", "y",
    "2 lines",
    '["P:1","P:2","P:3","P:4"]',
    "F:1", "F:2",
    "3 lines",
    "true 3 [0,3] status: exit status 3",
    "no error",
    '5 [5,0] /' + 'NODE/: exit status 5',
    '5 [5,0] /' + 'NODE/: exit status 5',
    "RangeError boom",
    "plain is not a command function; define it with function$, or mark it with command() from \"shljs\"",
    "the command ${...} is a number, not a string or a command function",
    "the command function status returned a string, not an exit status (an integer)",
    "'2>' works only for an external command; count is a command function",
    "",
  ].join("\n").replaceAll("/NODE/", process.execPath));
  assert.equal(r.status, 0);
});

test("lists, background commands and built-in commands", () => {
  const r = run("list.shljs");
  assert.equal(r.stdout, [
    "or-ran", "a", "b", "c", "a", "caught 3", "caught 4", "semi", "caught 5", "TypeError",
    "1", "i 1",
    "started", "bg", "wait caught 6",
    "test",
    "caught 1 cd: no-such-dir.tmp: No such file or directory",
    "cd-failed",
    "1,2 b c1",
    "caught 1 export: '1A': not a valid identifier",
    "not-in-x", "x1 in-x", "x1 closed",
    "x2 closed",
    "x3 line caught 9", "x3 in-x", "x3 closed",
    "x4 started", "x4 late", "x4 closed",
    "end",
    "",
  ].join("\n"));
  const exec = process.execPath;
  assert.equal(r.stderr, `shljs: list.shljs:44: ${exec}: exit status 7\nshljs: list.shljs:96: ${exec}: exit status 8\n`);
  assert.equal(r.status, 0);
});

test("exit", () => {
  const r = run("exit.shljs");
  assert.equal(r.stdout, "before\n");
  assert.equal(r.status, 3);
});

test("async and await are added", () => {
  const r = run("async.shljs");
  assert.equal(r.stdout, ["hello a", "hello a!", "9", "undefined", "X", "Y", "method", "end", ""].join("\n"));
  assert.equal(r.stderr, "shljs: warning: async.shljs:17: the method greet becomes async (it runs commands): calls of it as a method (obj.m()) get no await, so write await where it is called\n" +
    "shljs: warning: async.shljs:26: this function becomes async (it runs commands), and the function it is given to may not wait for it; use for ... of instead of forEach, or await what it returns\n");
  assert.equal(r.status, 0);
});

// The interactive mode, with its input from a pipe (PLAN 5.6), without the
// rc file of whoever runs the tests (PLAN 5.20).
const repl = (input, ...args) => spawnSync(process.execPath, [bin, "--norc", ...args], { cwd, encoding: "utf8", input });

test("the interactive mode", () => {
  const node = JSON.stringify(process.execPath);
  const r = repl([
    "let x = 2",
    "const node = " + node,
    "$ ${node} -e \"console.log(process.argv[1])\" `hi${x}`",
    "function f() {",
    "  $ ${node} -e \"console.log('in f')\"",
    "",
    "  return 7",
    "}",
    "const y = f()",
    "y + 1",
    "$",
    "${node} -e \"process.exit(3)\"",
    "${node} -e \"console.log(1)\" && ${node} -e \"console.log(2)\"",
    "$",
    "noSuch",
    "x = `a",
    "b`",
    "$ ${node} -e \"process.exit(0)\" | |",
    "$ exit 5",
    "console.log('never')",
    "",
  ].join("\n"));
  // The prompt of a continued input is "| " from Node.js 24, "... " before.
  assert.equal(r.stdout.replace(/\.\.\.(?:\.\.)* /g, "| "), [
    "> > > hi2",
    "> | | | | > in f",
    "> 8",
    "> $ $ 1",
    "2",
    "$ > Uncaught ReferenceError: noSuch is not defined",
    "> | 'a\\nb'",
    "> > ",
  ].join("\n"));
  assert.equal(r.stderr, `shljs: ${process.execPath}: exit status 3\nshljs: repl:1: a command is missing before '|'\n`);
  assert.equal(r.status, 5);
});

test("the interactive mode, in the shell mode", () => {
  // (process.execPath in ${...}: a path of Windows has \\ and blanks.)
  const r = repl('${process.execPath} -e "console.log(4)"\n$\n1 + 1\n', "--sh");
  assert.equal(r.stdout, "$ 4\n$ > 2\n> ");
  assert.equal(r.status, 0);
});

test("the interactive mode: >$ assigns to a name of an earlier input (PLAN 5.49)", () => {
  const r = repl("echo 1 >$ out\necho 2 >$ out\n$\nfor await (const l of out) console.log(l)\nconst k = 1\n$\necho 3 >$ k\n", "--sh");
  assert.equal(r.stdout, "$ $ $ > 2\n> > $ $ ");
  assert.match(r.stderr, /k is a constant|constant/);
  assert.equal(r.status, 0);
});

test("jobs, fg and bg without job control", () => {
  const r = run("nojobs.shljs");
  const why = "no job control (the interactive mode from a terminal, with the helper built)";
  assert.equal(r.stdout, `1 jobs: ${why}\n1 fg: ${why}\n1 bg: ${why}\n`);
  assert.equal(r.status, 0);
});

test("alias and unalias (PLAN 5.18)", () => {
  const r = run("alias.shljs");
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, [
    "said: hello", "-X", "a b c", "p|q|",
    "alias hi=${up}", 'alias pr=${"printf"}', "alias sy='echo said:'", 'alias two=${["echo", "a b"]}',
    "alias sy='echo said:'", "no nope",
    "E: once", "quoted", "value", "sy is gone", "no cd", "no c", "no 42", "abc",
    "[1 2][a\"b][c d]", "alias q='show '\\''1 2'\\'' \"a\\\"b\" c\\ d'",
    "B x", "l1 loops", "no str", "no u", "",
  ].join("\n"));
  assert.equal(r.status, 0);
});

test("a stage that ends stops the stages before it (PLAN 5.38)", () => {
  const started = Date.now();
  // A mark of this run, in the stages' command lines, that no other
  // process has (a shell that greps for it would).
  const mark = `shljs538-${process.pid}-${started}`;
  const r = spawnSync(process.execPath, [bin, "cut.shljs"], { cwd, encoding: "utf8", timeout: 30000, env: { ...process.env, SHLJS_CUT_MARK: mark } });
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, [
    "127 [0,127] nosuchcmd_shljs: command not found",
    '2 [0,2] /NODE/: exit status 2',
    "a",
    "A",
    "done",
    "",
  ].join("\n").replaceAll("/NODE/", process.execPath));
  assert.equal(r.status, 0);
  // Each would wait for ever without PLAN 5.38: the stages before write
  // nothing more. Windows is slow to start and end processes (#92).
  assert.ok(Date.now() - started < 20000, `took ${Date.now() - started} ms`);
  if (process.platform !== "win32") {
    // The helper, which has the stages in its arguments, may not have
    // exited yet when shljs has read its last line: only the stages count.
    const ps = spawnSync("ps", ["-axo", "command"], { encoding: "utf8" });
    const left = ps.stdout.split("\n").filter((l) => l.includes(mark) && !l.includes("shljs-job"));
    assert.deepEqual(left, [], "a stopped stage is left");
  }
});

test("built-ins in a pipeline and with redirections; cd sets PWD (PLAN 5.21)", () => {
  const r = run("builtinpipe.shljs");
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, [
    "alias zz='echo z'", "alias aa='echo a'", "ALIAS AA='ECHO A'", "2",
    "got alias zz='echo z'", "no nope", "PWD PWD", "",
  ].join("\n"));
  assert.equal(r.status, 0);
});

test("alias: a value that cannot be one", () => {
  const r = run("aliasbad.shljs");
  assert.match(r.stderr, /alias: x: the value is an object; write a command function, an array or a string/);
  assert.equal(r.status, 2);
});

// The interactive mode with an rc file (PLAN 5.20): files has the files of
// $XDG_CONFIG_HOME/shljs (rc.shljs and what it imports).
function withRc(files, input, ...args) {
  // (realpathSync: the path of a .shljs file imported is the real one.)
  const config = realpathSync(mkdtempSync(join(tmpdir(), "shljs-rc-")));
  try {
    mkdirSync(join(config, "shljs"));
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(dirname(join(config, "shljs", name)), { recursive: true });
      writeFileSync(join(config, "shljs", name), text);
    }
    const r = spawnSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8", input, env: { ...process.env, XDG_CONFIG_HOME: config } });
    return { ...r, rc: join(config, "shljs", "rc.shljs") };
  } finally {
    rmSync(config, { recursive: true, force: true });
  }
}

const rcFiles = {
  "rc.shljs": [
    "const early = answer + 1;",
    'import answer, { greet as hello } from "./lib.js";',
    'import * as ns from "./lib.js";',
    'import { pkg } from "pkg";',
    'const { up } = await import("./up.shljs");',
    "$ alias -f up",
    "$ alias two='echo two'",
    "function$ hi(args, input, output) {",
    "  $ echo hi ${args}",
    "}",
    "$ alias -f hi",
    "",
  ].join("\n"),
  // A package next to the rc file: found from there, not from the working
  // directory, by its "import" condition.
  "node_modules/pkg/package.json": '{ "name": "pkg", "exports": { "import": "./esm.mjs", "require": "./cjs.cjs" } }\n',
  "node_modules/pkg/esm.mjs": 'export const pkg = "pkg esm";\n',
  "node_modules/pkg/cjs.cjs": 'exports.pkg = "pkg cjs";\n',
  "lib.js": 'export const greet = (n) => `hello ${n}`;\nexport default 42;\n',
  "up.shljs": [
    'import { command } from "shljs";',
    "export async function up(args, input, output) {",
    "  for await (const x of input) await output.put(x.toUpperCase());",
    "}",
    "command(up);",
    "",
  ].join("\n"),
};

test("the rc file of the interactive mode (PLAN 5.20)", () => {
  const r = withRc(rcFiles, 'early\nhello("rc")\nns.default\npkg\n$ echo abc | up\n$ two\n$ hi there\n');
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, "> 43\n> 'hello rc'\n> 42\n> 'pkg esm'\n> ABC\n> two\n> hi there\n> ");
  assert.equal(r.status, 0);
});

test("the rc file: also with --sh, not with --norc", () => {
  const sh = withRc(rcFiles, "hi sh\n", "--sh");
  assert.equal(sh.stdout, "$ hi sh\n$ ");
  const norc = withRc(rcFiles, "typeof hello\n", "--norc", "--sh");
  assert.equal(norc.stdout, "$ $ ");
  assert.match(norc.stderr, /typeof: command not found/);
  const usage = withRc(rcFiles, "", "--norc", "--norc");
  assert.equal(usage.status, 2);
});

test("the rc file: failures and a missing file", () => {
  // A failed command line, a JavaScript error in a .shljs file it imports,
  // and a transpile error: each says where, and the interactive mode goes on.
  const status = withRc({ "rc.shljs": "const ok = 1;\n$ false\nconst no = 2;\n" }, "ok\ntypeof no\n");
  assert.equal(status.stderr, `shljs: ${status.rc}:2: false: exit status 1\n`);
  assert.equal(status.stdout, "> 1\n> 'undefined'\n> ");
  const imported = withRc({ "rc.shljs": 'await import("./bad.shljs");\n', "bad.shljs": "$ ls |\n" }, "1\n");
  assert.equal(imported.stderr, `shljs: ${imported.rc.replace(/rc\.shljs$/, "bad.shljs")}:1: a command is missing after '|'\n`);
  assert.equal(imported.stdout, "> 1\n> ");
  const syntax = withRc({ "rc.shljs": "const ok = 1;\n$ ls |\n" }, "typeof ok\n");
  assert.equal(syntax.stderr, `shljs: ${syntax.rc}:2: a command is missing after '|'\n`);
  assert.equal(syntax.stdout, "> 'undefined'\n> ");
  const none = withRc({}, "1\n");
  assert.equal(none.stderr, "");
  assert.equal(none.stdout, "> 1\n> ");
});

test("greet, only when stdin and stdout are terminals (PLAN 5.40)", () => {
  const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const runtime = new URL("../src/runtime.js", import.meta.url).href;
  // A child sets isTTY for a while, as a pseudo-terminal is hard to make.
  const greet = (tty, call) => spawnSync(process.execPath, ["--input-type=module", "-e", `
    import { greet } from ${JSON.stringify(runtime)};
    process.stdin.isTTY = ${tty[0]}; process.stdout.isTTY = ${tty[1]};
    ${call};
  `], { encoding: "utf8" }).stdout;
  const head = `Welcome to ShlJS ${version}.\nA line of $ alone switches between JavaScript and shell modes.\n`;
  const tail = `Documentation: https://github.com/shima3/shljs/blob/v${version}/docs/REFERENCE.md\n`;
  assert.equal(greet([true, true], 'greet("js")'), `${head}It is in JavaScript mode now.\n${tail}`);
  assert.equal(greet([true, true], 'greet("sh")'), `${head}It is in shell mode now.\n${tail}`);
  assert.equal(greet([true, true], "greet()"), head + tail);
  assert.equal(greet([false, true], 'greet("js")'), "");
  assert.equal(greet([true, false], 'greet("js")'), "");
});

test("the standard rc file, and no import declarations in an input (PLAN 5.30)", () => {
  // Without an rc file, the standard one imports glob and greet, which
  // prints nothing here: the input is a pipe.
  const none = withRc({}, "typeof glob\ntypeof greet\n$ echo a*.shljs\n");
  assert.equal(none.stderr, "");
  assert.equal(none.stdout, "> 'function'\n> 'function'\n> alias.shljs aliasbad.shljs args.shljs arrow.shljs async.shljs\n> ");
  // With an rc file, only that file runs.
  const own = withRc({ "rc.shljs": "const ok = 1;\n" }, "typeof glob\n");
  assert.equal(own.stdout, "> 'undefined'\n> ");
  // An import declaration in an input is an error, and the mode goes on.
  // Both errors name the rc file, where an input cannot go (S9's review, #79).
  const r = withRc({ "rc.shljs": "const ok = 1;\n" }, 'import command { shljs as glob } from "shljs/glob";\n$ echo *.txt\n1\n');
  assert.equal(r.stderr, [
    `shljs: repl:1: an input of the interactive mode cannot have import declarations. Put them in the rc file (${r.rc}), which import command needs; await import("module") gives values, not names that command lines call (docs/REFERENCE.md, section 14)`,
    `shljs: repl:1: *.txt is a pattern, but no glob is in scope. Add one of these to the rc file (${r.rc}), and start shljs again:`,
    '  import command { shljs as glob } from "shljs/glob";',
    '  import command { bash_like as glob } from "shljs/glob";',
    '  import command { zsh_like as glob } from "shljs/glob";',
    "or quote it ('*.txt') to pass it as text. How they differ: docs/REFERENCE.md, section 20.",
    "",
  ].join("\n"));
  assert.equal(r.stdout, "> > > 1\n> ");
  const norc = withRc({ "rc.shljs": "const ok = 1;\n" }, "$ echo *.txt\n", "--norc");
  assert.match(norc.stderr, /Add one of these to the rc file \(.*rc\.shljs\), and start shljs without --norc:/);
  // Without an rc file of one's own, the standard one has glob.
  const bare = withRc({}, "$ echo *.txt\n", "--norc");
  assert.equal(bare.stderr, "shljs: repl:1: *.txt is a pattern, but no glob is in scope: --norc leaves out the standard rc file, which imports one. Start shljs without --norc, or quote it ('*.txt') to pass it as text.\n");
});

test("shljs.prompt, shljs.mode, shljs.preexec and shljs.postexec (PLAN 5.20)", () => {
  const r = repl([
    "shljs.prompt = () => `[${shljs.mode}] `",
    "shljs.preexec = (input) => `<${input}>\\n`",
    "shljs.postexec = ({ input, ms, failed }) => `{${input} ${typeof ms} ${failed}}\\n`",
    "1 + 1",
    "",
    "null.x",
    "$",
    "${process.execPath} -e \"console.log('hi')\"",
    "${process.execPath} -e \"process.exit(1)\"",
    "$",
    "shljs.preexec = shljs.postexec = null",
    'shljs.mode = "sh"',
    'shljs.prompt = async () => "x"',
    "2",
    "3",
    "shljs.prompt = null",
    "4",
    "",
  ].join("\n"));
  const post = "shljs.postexec = ({ input, ms, failed }) => `{${input} ${typeof ms} ${failed}}\\n`";
  const node = "${process.execPath} -e \"console.log('hi')\"";
  const exit = "${process.execPath} -e \"process.exit(1)\"";
  const [head, tail] = r.stdout.split(/Uncaught TypeError: shljs\.mode is read only: a line of \$ alone switches the mode\n(?:    at .*\n)*/);
  assert.equal(head, [
    "> [Function (anonymous)]",
    "[js] [Function (anonymous)]",
    // postexec is called after the input that set it.
    `[js] <${post}>`, "[Function (anonymous)]", `{${post} number false}`,
    "[js] <1 + 1>", "2", "{1 + 1 number false}",
    // Nothing for a blank line.
    "[js] <null.x>", "Uncaught TypeError: Cannot read properties of null (reading 'x')", "{null.x number true}",
    // The mode is "sh" after a line of $.
    `[js] [sh] <${node}>`, "hi", `{${node} number false}`,
    `[sh] <${exit}>`, `{${exit} number true}`,
    "[sh] [js] <shljs.preexec = shljs.postexec = null>", "null",
    "[js] ",
  ].join("\n"));
  // A function that returns a Promise: the default prompt, told once.
  assert.equal(tail, "[js] [AsyncFunction (anonymous)]\n> 2\n> 3\n> null\n> 4\n> ");
  assert.equal(r.stderr, "shljs: " + process.execPath + ": exit status 1\nshljs: warning: shljs.prompt returned a Promise; give a function that is not async\n");
});

test("shljs.prompt from the rc file", () => {
  const r = withRc({ "rc.shljs": 'shljs.prompt = () => (shljs.mode === "sh" ? "S$ " : "J> ");\n' }, "1\n$\n");
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, "J> 1\nJ> S$ ");
});

test("command functions called by their names, and import command (PLAN 5.20)", () => {
  const r = run("named.shljs");
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, [
    "[A B]", "xyz", "hey!", "external up: 127", "inner", "no inner here: 127",
    "aliased", "AGAIN",
    'notCommand is a function that is not a command function; import command takes command functions (define them with function$, or mark them with command() from "shljs")',
    "whisper", "no shout: default is the name there", "external plain: 127", "aliased whisper",
    "",
  ].join("\n"));
  assert.equal(r.status, 0);
});

test("the interactive mode remembers command functions by their names (PLAN 5.20)", () => {
  const r = withRc({ "rc.shljs": 'import command { low } from "./namedlib.shljs";\nimport command * as lib from "./namedlib.shljs";\n', "namedlib.shljs": readFileSync(new URL("./scripts/namedlib.shljs", import.meta.url), "utf8") }, [
    "function$ up(args, input, output) {",
    "  for await (const x of input) await output.put(x.toUpperCase());",
    "}",
    "$ echo abc | up",
    "$",
    "echo XYZ | low",
    "$",
    "function up() {}",
    "$ 'echo' q | up || 'echo' external",
    "$ whisper",
    "",
  ].join("\n"));
  // The prompt of a continued input is "| " from Node.js 24, "... " before.
  assert.equal(r.stdout.replace(/\.\.\.(?:\.\.)* /g, "| "), "> | | > ABC\n> $ xyz\n$ > > external\n> whisper\n> ");
});

test("the output of a command function is in the file of > when the line ends", () => {
  const r = run("redirdone.shljs");
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, "short reads: 0\n");
});

test("the working directory of a stage, and env (PLAN 5.21)", () => {
  const r = run("stagecwd.shljs");
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, [
    "after cd | x: top", "inner: sub, process: top", "child: sub", "made: made", "after cd &: top",
    "env -C: sub", "joined: sub", "where: sub", "after env -C cd: top", "no nope",
    "E=1", "U=undefined", "SHLJS_F=2 SHLJS_U=u", "PWD: true", "",
  ].join("\n"));
  assert.equal(r.status, 0);
});

test("a command function overrides a built-in; builtin (PLAN 5.21)", () => {
  const r = run("override.shljs");
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, ["now in sub", "back", "not moved", "my alias x=y", "q", "b c", ""].join("\n"));
  assert.equal(r.status, 0);
});

test("the interactive mode: $ up for a function$ variable of an earlier input warns (PLAN 5.23)", () => {
  const r = repl([
    'const up = function$ up(a, i, o) { for (const x of i) o.put(x + "!"); };',
    "$ echo x | up",
    "$ echo y | ${up}",
    // Not n: the Ubuntu runners have the command n (a manager of Node.js).
    "const shljs_no_cmd = 1;",
    "$ shljs_no_cmd",
    "",
  ].join("\n"));
  assert.equal(r.stdout, "> > > y!\n> > > ");
  assert.equal(r.stderr, [
    "shljs: warning: repl:1: up is a variable that holds a command function, which a command line does not call by name; call it as ${up}, or this runs the external command up",
    "shljs: up: command not found",
    "shljs: shljs_no_cmd: command not found",
    "",
  ].join("\n"));
});

test("the interactive mode: a function$ of an earlier input overrides a built-in (PLAN 5.21)", () => {
  const r = repl([
    "function$ jobs(args, input, output) { output.put(\"my jobs\") }",
    "$ jobs | cat",
    "$ builtin jobs || 'echo' no job control",
    "",
  ].join("\n"));
  assert.equal(r.stdout, "> > my jobs\n> no job control\n> ");
});

test("an input that fails with a SyntaxError does not forget the names (PLAN 5.20)", () => {
  const r = withRc({ "rc.shljs": 'import command * as lib from "./namedlib.shljs";\n', "namedlib.shljs": readFileSync(new URL("./scripts/namedlib.shljs", import.meta.url), "utf8") }, [
    "function$ up(args, input, output) {",
    "  await output.put(\"UP\");",
    "}",
    "const up = 1",
    "const lib = {}",
    "$ up",
    "$ whisper",
    "",
  ].join("\n"));
  // (The repl shows the SyntaxError on stdout.)
  assert.equal(r.stdout.replace(/\.\.\.(?:\.\.)* /g, "| "), [
    "> | | > Uncaught SyntaxError: Identifier 'up' has already been declared",
    "> Uncaught SyntaxError: Identifier 'lib' has already been declared",
    "> UP", "> whisper", "> ",
  ].join("\n"));
});
