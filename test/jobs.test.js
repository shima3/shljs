// Tests of job control (PLAN 5.7): the helper shljs-job alone, and the
// interactive mode in a pseudo-terminal made by script(1). They are skipped
// on Windows and when there is no helper (`npm run build-helper`). The
// helper is the one ShlJS finds (src/helper.js): in a package installed from
// `npm pack`, the shipped one (PLAN 5.19, .github/workflows/helpers.yml).

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { findHelper } from "../src/helper.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const helper = findHelper();
const skip = process.platform === "win32" ? "not on Windows" : !helper ? "no helper" : false;

// SHLJS_JOB_HELPER comes first: the file it names, or none if there is no
// such file (not one built or shipped). In a process of its own, as the
// environment is read when findHelper runs; on every system, since it only
// looks for files. (The built and the shipped one: the tests below, and
// .github/workflows/helpers.yml.)
test("findHelper and SHLJS_JOB_HELPER", () => {
  const found = (value) => {
    const code = `import { findHelper } from ${JSON.stringify(new URL("../src/helper.js", import.meta.url).href)}; console.log(JSON.stringify(findHelper()));`;
    const r = spawnSync(process.execPath, ["--input-type=module", "-e", code], { env: { ...process.env, SHLJS_JOB_HELPER: value }, encoding: "utf8" });
    assert.equal(r.stderr, "");
    return JSON.parse(r.stdout);
  };
  const file = fileURLToPath(import.meta.url);
  assert.equal(found(file), file);
  assert.equal(found(join(root, "no-such-helper")), null);
});

// Runs the helper with args; returns the lines of its channel (fd 3).
function runHelper(args) {
  return new Promise((resolve) => {
    const child = spawn(helper, args, { stdio: ["ignore", "pipe", "pipe", "pipe"] });
    let channel = "";
    let stdout = "";
    child.stdio[3].on("data", (d) => { channel += d; });
    child.stdout.on("data", (d) => { stdout += d; });
    child.on("close", (code) => resolve({ code, stdout, lines: channel.trim().split("\n") }));
  });
}

test("the helper: statuses of the stages", { skip }, async () => {
  // yes is killed by SIGPIPE when head ends.
  let r = await runHelper(["0", "p", "2", "1", "yes", "p", "1", "2", "3", "head", "-n", "1"]);
  assert.equal(r.code, 0);
  assert.equal(r.stdout, "y\n");
  assert.match(r.lines[0], /^started \d+$/);
  assert.equal(r.lines[1], "exit s13 c0");
  // A command that cannot start; 2>&1 (o).
  r = await runHelper(["0", "1", "2", "1", "no-such-command-shljs", "0", "1", "o", "3", "sh", "-c", "echo e >&2; exit 4"]);
  assert.equal(r.stdout, "e\n");
  assert.equal(r.lines.at(-1), "exit e2 c4");
  // -e NAME=VALUE for one stage only (PLAN 5.12).
  r = await runHelper(["-e", "SHLJS_H=h=1", "0", "p", "2", "3", "sh", "-c", "echo $SHLJS_H", "p", "1", "2", "3", "sh", "-c", "cat; echo \"[$SHLJS_H]\""]);
  assert.equal(r.stdout, "h=1\n[]\n");
  assert.equal(r.lines.at(-1), "exit c0 c0");
  // Bad arguments.
  r = await runHelper(["0", "1", "2", "5", "true"]);
  assert.equal(r.code, 2);
  r = await runHelper(["-e", "NOEQUALS", "0", "1", "2", "1", "true"]);
  assert.equal(r.code, 2);
});

test("the helper with --pipes: no process group of its own (PLAN 5.15)", { skip }, async () => {
  // The commands are in the process group of the helper's parent.
  const pgid = String(spawnSync("ps", ["-o", "pgid=", "-p", String(process.pid)]).stdout).trim();
  let r = await runHelper(["--pipes", "0", "p", "2", "3", "sh", "-c", "ps -o pgid= -p $$", "p", "1", "2", "1", "cat"]);
  assert.equal(r.stdout.trim(), pgid);
  assert.equal(r.lines.at(-1), "exit c0 c0");
  r = await runHelper(["--pipes", "0", "p", "2", "1", "yes", "p", "1", "2", "3", "head", "-n", "1"]);
  assert.equal(r.stdout, "y\n");
  assert.equal(r.lines.at(-1), "exit s13 c0");
  // SIGINT does not end the helper, which tells how the command ended.
  // SIGINT goes to the helper after the command says that it has started,
  // not after a fixed time (as the tests of Ctrl-Z below, shima3/shljs#58):
  // the helper is ready for SIGINT before it starts the command.
  const child = spawn(helper, ["--pipes", "0", "1", "2", "3", "sh", "-c", "trap '' INT; echo go >&2; sleep 0.5; exit 3"], { stdio: ["ignore", "ignore", "pipe", "pipe"] });
  let channel = "";
  child.stdio[3].on("data", (d) => { channel += d; });
  let errors = "";
  let sent = false;
  child.stdio[2].on("data", (d) => {
    errors += d;
    if (!sent && errors.includes("go\n")) sent = child.kill("SIGINT");
  });
  const code = await new Promise((resolve) => child.on("close", resolve));
  assert.equal(code, 0);
  assert.equal(sent, true);
  assert.equal(channel.trim().split("\n").at(-1), "exit c3");
});

// On macOS a pipe of sockets fails now and then with ENOTCONN under load;
// the helper joins the commands by OS pipes (PLAN 5.15).
test("macOS: yes | head under load, by the helper's pipes", { skip: process.platform !== "darwin" ? "only on macOS" : skip }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "shljs-pipes-"));
  const script = join(dir, "yh.shljs");
  writeFileSync(script, "for (let i = 0; i < 60; i++) {\n  $ yes | head -n 2 > /dev/null\n}\n");
  try {
    const runs = Array.from({ length: 12 }, () => new Promise((resolve) => {
      const child = spawn(process.execPath, [join(root, "bin", "shljs.js"), script], { stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, SHLJS_JOB_HELPER: helper } });
      let err = "";
      child.stderr.on("data", (d) => { err += d; });
      child.on("close", (code) => resolve({ code, err }));
    }));
    for (const r of await Promise.all(runs)) assert.deepEqual(r, { code: 0, err: "" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The interactive mode in a pseudo-terminal. script wants its standard
// input to be a pipe, not the socket that node gives, hence the relay. It is
// node, not cat: the cat of uutils coreutils (Ubuntu 26.04) keeps what it
// reads from a socket until the end when it writes to a pipe, so the keys
// did not reach script (WSL, 2026-12-05).
function session() {
  const relay = `"${process.execPath}" -e 'process.stdin.pipe(process.stdout)'`;
  const command = process.platform === "darwin"
    ? `${relay} | script -q /dev/null "${process.execPath}" bin/shljs.js --sh | ${relay}`
    : `${relay} | script -qfc '"${process.execPath}" bin/shljs.js --sh' /dev/null | ${relay}`;
  // An empty HOME, and no XDG_CONFIG_HOME, so that no rc file is read (PLAN
  // 5.20).
  const home = mkdtempSync(join(tmpdir(), "shljs-jobs-"));
  const env = { ...process.env, HOME: home, SHLJS_JOB_HELPER: helper };
  delete env.XDG_CONFIG_HOME;
  const child = spawn("sh", ["-c", command], { cwd: root, env });
  let out = "";
  let waiting = null;
  child.stdout.on("data", (d) => {
    out += String(d).replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "").replace(/\r/g, "");
    if (waiting && waiting.pattern.test(out)) waiting.resolve();
  });
  // Waits until the output has pattern (with a limit).
  const until = (pattern) => new Promise((resolve, reject) => {
    if (pattern.test(out)) return resolve();
    const timer = setTimeout(() => reject(new Error(`no ${pattern} in ${JSON.stringify(out)}`)), 10000);
    waiting = { pattern, resolve: () => { clearTimeout(timer); waiting = null; resolve(); } };
  });
  return {
    send: (text) => child.stdin.write(text),
    until,
    output: () => out,
    async end() {
      // Ctrl-D ends ShlJS; the end of the input ends the relay and script.
      child.stdin.end("\x04");
      await new Promise((resolve) => child.on("close", resolve));
      rmSync(home, { recursive: true, force: true });
    },
  };
}

const scriptMissing = spawnSync("sh", ["-c", "command -v script"]).status !== 0;

// A command that says on its standard error that it has started: a test
// waits for that line, not for a fixed time, before it sends Ctrl-Z or
// Ctrl-C, which is lost if it comes before the command (a fixed 300 ms was
// too short on a busy macOS runner, shima3/shljs#57). tag tells the lines
// of one session apart.
const sleeper = (tag) => `sh -c 'echo ${tag} >&2; exec sleep 30'`;
// Waits for the tag, then 100 ms more: the helper gives the terminal to the
// command (tcsetpgrp, helper/src/job.rs) after spawn returns, and the
// command may write the tag before that (S9's review of shima3/shljs#58).
const started = async (s, tag) => {
  await s.until(new RegExp(`\\n${tag}\\n`));
  await new Promise((r) => setTimeout(r, 100));
};
const literally = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test("Ctrl-Z, jobs, bg and fg", { skip: skip || (scriptMissing && "no script(1)") }, async () => {
  const s = session();
  try {
    await s.until(/\$ $/);
    const sleep = sleeper("go1");
    // jobs shows its words quoted as they were written (PLAN 5.25).
    const name = literally(sleep);
    s.send(`${sleep}\r`);
    await started(s, "go1");
    s.send("\x1a");
    await s.until(new RegExp(`\\[1\\]\\+  Stopped  ${name}\\n\\$ $`));
    s.send("jobs\r");
    await s.until(new RegExp(`jobs\\n\\[1\\]\\+  Stopped  ${name}\\n\\$ $`));
    s.send("bg\r");
    await s.until(new RegExp(`\\[1\\]\\+  ${name} &\\n\\$ $`));
    s.send("jobs\r");
    await s.until(new RegExp(`\\[1\\]\\+  Running  ${name}\\n\\$ $`));
    // jobs in a pipeline (PLAN 5.21).
    s.send("jobs | cat\r");
    await s.until(new RegExp(`jobs \\| cat\\n\\[1\\]\\+  Running  ${name}\\n\\$ $`));
    s.send("fg %1\r");
    await s.until(new RegExp(`fg %1\\n${name}\\n`));
    await new Promise((r) => setTimeout(r, 300));
    s.send("\x03");
    await s.until(/sh: interrupted\n\$ $/);
    s.send("jobs\r");
    await s.until(/jobs\n\$ $/);
  } finally {
    await s.end();
  }
});

test("jobs of &: Done, Exit and the current job", { skip: skip || (scriptMissing && "no script(1)") }, async () => {
  const s = session();
  try {
    await s.until(/\$ $/);
    s.send("sleep 30 | cat &\r");
    await s.until(/\[1\] sleep 30 \| cat &\n\$ $/);
    s.send("sh -c 'exit 3' &\r");
    await s.until(/\[2\]\+  Exit 3  sh -c 'exit 3' &\n/);
    const sleep = sleeper("go2");
    // jobs shows its words quoted as they were written (PLAN 5.25).
    const name = literally(sleep);
    s.send(`echo one && ${sleep}\r`);
    await started(s, "go2");
    s.send("\x1a");
    await s.until(new RegExp(`\\[2\\]\\+  Stopped  ${name}\\n\\$ $`));
    s.send("jobs\r");
    await s.until(new RegExp(`\\[1\\]   Running  sleep 30 \\| cat &\\n\\[2\\]\\+  Stopped  ${name}\\n\\$ $`));
    s.send("fg 1\r");
    await s.until(/sleep 30 \| cat\n/);
    await new Promise((r) => setTimeout(r, 300));
    s.send("\x03");
    await s.until(/cat: interrupted\n\$ $/);
    // The rest of a list stopped by Ctrl-Z was abandoned: fg goes on with
    // the pipeline.
    s.send("fg\r");
    await s.until(new RegExp(`fg\\n${name}\\n`));
    await new Promise((r) => setTimeout(r, 300));
    s.send("\x03");
    await s.until(new RegExp(`fg\\n${name}\\n.*sh: interrupted\\n\\$ $`, "s"));
  } finally {
    await s.end();
  }
});

test("Ctrl-Z on a line with >$ (PLAN 5.11)", { skip: skip || (scriptMissing && "no script(1)") }, async () => {
  const s = session();
  try {
    await s.until(/\$ $/);
    // >$ name: the stream stays in the name, and fg writes the rest into it.
    s.send("sh -c 'echo a; echo go3 >&2; sleep 2; echo b' >$ out\r");
    await started(s, "go3");
    s.send("\x1a");
    await s.until(/\[1\]\+  Stopped  sh -c [^\n]*\n\$ $/);
    s.send("fg\r");
    await s.until(/fg\nsh -c [^\n]*\n\$ $/);
    s.send("$\r");
    await s.until(/\n> $/);
    s.send("(await Array.fromAsync(out)).join()\r");
    await s.until(/'a,b'\n> $/);
    // >$ [pattern]: nothing is put, and the writer stops when it goes on.
    s.send("$\r");
    await s.until(/\n\$ $/);
    s.send("sh -c 'echo x; echo go4 >&2; sleep 2; echo y; echo z >&2' >$ [p]\r");
    await started(s, "go4");
    s.send("\x1a");
    await s.until(/\[1\]\+  Stopped  sh -c [^\n]*\n\$ $/);
    s.send("fg\r");
    await s.until(/fg\nsh -c [^\n]*\n\$ $/);
    s.send("$\r");
    await s.until(/\n> $/);
    s.send("typeof p\r");
    await s.until(/'undefined'\n> $/);
    assert.doesNotMatch(s.output(), /\nz\n/);
    // The name of a command function is not quoted (PLAN 5.25).
    s.send("const { command } = await import(\"shljs\"); const f = [async (a, i, o) => { for await (const x of i) await o.put(x); }][0]; command(f);\r");
    await s.until(/\n> $/);
    s.send(`$ ${sleeper("go5")} | \${f}\r`);
    await started(s, "go5");
    s.send("\x1a");
    await s.until(new RegExp(`\\[1\\]\\+  Stopped  ${literally(sleeper("go5"))} \\| \\(command function\\)\\n> $`));
  } finally {
    await s.end();
  }
});

test("with the helper: cd in a pipeline, env -C, -i and -u (PLAN 5.21)", { skip: skip || (scriptMissing && "no script(1)") }, async () => {
  const s = session();
  try {
    await s.until(/\$ $/);
    // The external commands of a stage run in its directory.
    s.send("cd test && pwd | cat\r");
    await s.until(/\/test\n\$ $/);
    s.send("cd .. | cat\r");
    await s.until(/cd \.\. \| cat\n\$ $/);
    s.send("pwd\r");
    await s.until(/\/test\n\$ $/);
    s.send("cd ..\r");
    await s.until(/cd \.\.\n\$ $/);
    // env -C elsewhere, and -i, -u, which go through sh.
    s.send("env -C test sh -c 'pwd; echo $PWD' | cat\r");
    await s.until(/\/test\n\S*\/test\n\$ $/);
    s.send("env -i A=1 printenv\r");
    await s.until(/printenv\nA=1\n\$ $/);
    s.send("env -u HOME printenv HOME || echo no HOME\r");
    await s.until(/no HOME\n\$ $/);
  } finally {
    await s.end();
  }
});
