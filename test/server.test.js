// Tests of the server of the browser runtime, a prototype (PLAN 5.24): what
// it answers to the requests of a page. On Windows too, since the server
// works there after shima3/shljs#60 (S9, 2026-12-06; PLAN 5.14).

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { networkInterfaces, tmpdir } from "node:os";
import { join } from "node:path";
import { request } from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { serve } from "../src/server.js";

const windows = process.platform === "win32";

const JSON_TYPE = { "content-type": "application/json" };

const PAGE = [
  "$ printf hi >$ [x]",
  "$ cat a.txt | wc -l",
  "$ sh -c 'echo oops >&2; exit 3' | cat",
  "$ printf '%s\\n' ${words} >> a.txt",
  // No double quotes in the argument: on Windows, an MSYS program reads
  // them again (PLAN 5.8).
  "$ sh -c 'echo $GREETING ${PWD##*/}'",
  "$ cat < ${file}",
  "$ rm a.txt",
  "$ printf x > ${file}",
  "$ ${cmd} a.txt",
  "$ sh -c 'echo oops >&2' 2>&1",
];

let dir;
let server;
const refusedNames = [];
let base;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), "shljs-server-"));
  mkdirSync(join(dir, "web"));
  mkdirSync(join(dir, "data", "sub"), { recursive: true });
  // The command lines that the requests may ask for (PLAN 5.26), by line.
  writeFileSync(join(dir, "web", "page.shljs"), PAGE.join("\n") + "\n");
  writeFileSync(join(dir, "data", "a.txt"), "one\ntwo\nthree\n");
  process.env.SHLJS_SHOWN = "shown";
  server = serve({ web: join(dir, "web"), root: join(dir, "data"), allow: ["printf", "cat", "wc", "sh"], showEnv: ["SHLJS_SHOWN"], takeEnv: ["GREETING"], port: 0, refused: (h) => refusedNames.push(h) });
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.close();
  rmSync(dir, { recursive: true, force: true });
});

// Sends a request to run stages of the command line of the page at line,
// and gives back the JSON values it answered. Each stage is {words, redirs},
// and the first is stage 0 of item 0 unless from says otherwise.
async function runStages(line, stages, { env = {}, cwd = "/", file = "page.shljs", from = {} } = {}) {
  const { item = 0, stage = 0 } = from;
  stages = stages.map((s, k) => ({ item, stage: stage + k, redirs: [], ...s }));
  const res = await fetch(`${base}/shljs/run`, { method: "POST", headers: JSON_TYPE, body: JSON.stringify({ file, line, stages, env, cwd }) });
  return (await res.text()).split("\n").filter(Boolean).map((l) => JSON.parse(l));
}
const outs = (xs) => xs.filter((x) => "out" in x).map((x) => x.out);
const endOf = (xs) => xs.at(-1).end;

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

test("the environment and the directory that a page starts with", async () => {
  const x = await (await fetch(`${base}/shljs/env`)).json();
  assert.deepEqual(x, { env: { SHLJS_SHOWN: "shown" }, cwd: "/", takeEnv: ["GREETING"], version });
});

test("the browser runtime exports the version of the server (PLAN 5.39)", async () => {
  // The runtime, in a Node.js of its own: its fetch of a path goes to this
  // server. Not spawnSync: the server runs in this process.
  const code = `
    const real = globalThis.fetch;
    globalThis.fetch = (u, o) => real(new URL(u, process.argv[1]), o);
    const { version } = await import(process.argv[2]);
    console.log(version);
    process.exit(0);`;
  const child = spawn(process.execPath, ["--input-type=module", "-e", code, base, new URL("../src/browser/runtime.js", import.meta.url).href], { stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  let err = "";
  child.stdout.on("data", (d) => { out += d; });
  child.stderr.on("data", (d) => { err += d; });
  const status = await new Promise((ok) => child.on("close", ok));
  assert.equal(err, "");
  assert.equal(out, `${version}\n`);
  assert.equal(status, 0);
});

test("a pipeline, its output and its status", async () => {
  const xs = await runStages(2, [{ words: ["cat", "a.txt"] }, { words: ["wc", "-l"] }]);
  assert.deepEqual(outs(xs).map((l) => l.trim()), ["3"]);
  assert.deepEqual(endOf(xs), { status: 0 });
});

test("a failure gives the statuses and the standard error", async () => {
  const xs = await runStages(3, [{ words: ["sh", "-c", "echo oops >&2; exit 3"] }, { words: ["cat"] }]);
  assert.deepEqual(xs.filter((x) => "err" in x), [{ err: "oops" }]);
  const end = endOf(xs);
  assert.equal(end.status, 3);
  assert.deepEqual(end.statuses, [3, 0]);
});

test("a file redirection in root, the directory and the variables of the page", async () => {
  // The target written on the line is the one used, not the page's.
  let xs = await runStages(4, [{ words: ["printf", "%s\\n", "added"], redirs: [{ k: 0, target: "other.txt" }] }]);
  assert.deepEqual(endOf(xs), { status: 0 });
  assert.equal(readFileSync(join(dir, "data", "a.txt"), "utf8"), "one\ntwo\nthree\nadded\n");
  assert.equal(existsSync(join(dir, "data", "other.txt")), false);
  xs = await runStages(5, [{ words: ["sh", "-c", "echo $GREETING ${PWD##*/}"] }], { env: { GREETING: "hello" }, cwd: "/sub" });
  assert.deepEqual(outs(xs), ["hello sub"]);
  // ".." does not go out of root: "/" is root, as in a chroot.
  xs = await runStages(6, [{ words: ["cat"], redirs: [{ k: 0, target: "../../a.txt" }] }], { cwd: "/sub" });
  assert.equal(outs(xs).length, 4);
});

test("a hole of the line takes a string or an array of strings (PLAN 5.26)", async () => {
  const before = readFileSync(join(dir, "data", "a.txt"), "utf8");
  const xs = await runStages(4, [{ words: ["printf", "%s\\n", ["p", "q r"]], redirs: [{ k: 0 }] }]);
  assert.deepEqual(endOf(xs), { status: 0 });
  assert.equal(readFileSync(join(dir, "data", "a.txt"), "utf8"), `${before}p\nq r\n`);
});

test("a part of a pipeline gets no input from the server (PLAN 5.26)", async () => {
  // cat, the second stage of line 3, alone: it reads nothing, and ends.
  const xs = await runStages(3, [{ words: ["cat"] }], { from: { stage: 1 } });
  assert.deepEqual(outs(xs), []);
  assert.deepEqual(endOf(xs), { status: 0 });
});

test("the server refuses what it does not allow", async () => {
  const denied = async (line, stages, opts) => endOf(await runStages(line, stages, opts)).denied;
  // On the page, but not allowed.
  assert.match(await denied(7, [{ words: ["rm", "a.txt"] }]), /rm: the server does not run this command/);
  assert.match(await denied(8, [{ words: ["printf", "x"], redirs: [{ k: 0, target: "a.txt" }] }], { env: { PATH: "/tmp" } }), /does not take the environment variable PATH/);
  assert.match(await denied(8, [{ words: ["printf", "x"], redirs: [{ k: 0, target: "a.txt" }] }], { cwd: "/nowhere" }), /no such directory/);
  assert.match(await denied(8, [{ words: ["printf", "x"], redirs: [{ k: 0, target: { not: "a string" } }] }]), /does not let a command use this file/);
  // A hole of a redirection stays in root: /etc/passwd is root's etc/passwd.
  const xs = await runStages(6, [{ words: ["cat"], redirs: [{ k: 0, target: "/../../../etc/passwd" }] }]);
  assert.deepEqual(outs(xs), []);
  assert.notEqual(endOf(xs).status, 0);
  // Not on the page (PLAN 5.26): another argument, another command, a word
  // more, a redirection or a stage that the line does not have, a hole of
  // another kind, a line or a file with no command line, a command named
  // by a hole.
  const none = /no command line of the pages there has these commands/;
  assert.match(await denied(2, [{ words: ["cat", "/etc/passwd"] }]), none);
  assert.match(await denied(2, [{ words: ["rm", "a.txt"] }]), none);
  assert.match(await denied(2, [{ words: ["cat", "a.txt", "b.txt"] }]), none);
  assert.match(await denied(2, [{ words: ["cat", "a.txt"], redirs: [{ k: 0, target: "x" }] }]), none);
  assert.match(await denied(2, [{ words: ["cat", "a.txt"] }, { words: ["wc", "-l"] }, { words: ["cat"] }]), none);
  assert.match(await denied(2, [{ words: ["cat", "a.txt"] }, { words: ["wc", "-l"], stage: 0 }]), none);
  assert.match(await denied(4, [{ words: ["printf", "%s\\n", { not: "a string" }] }]), none);
  assert.match(await denied(4, [{ words: ["printf", "%01000000000d", "0"] }]), none);
  assert.match(await denied(99, [{ words: ["printf", "x"] }]), none);
  assert.match(await denied(2, [{ words: ["cat", "a.txt"] }], { file: "other.shljs" }), none);
  // A redirection written with its file cannot be left out (S9's review,
  // shima3/shljs#66): the lines added to a.txt would come to the page.
  assert.match(await denied(4, [{ words: ["printf", "%s\\n", "x"] }]), none);
  assert.match(await denied(10, [{ words: ["sh", "-c", "echo oops >&2"] }]), none);
  assert.deepEqual(outs(await runStages(10, [{ words: ["sh", "-c", "echo oops >&2"], redirs: [{ k: 0 }] }])), ["oops"]);
  assert.match(await denied(9, [{ words: ["cat", "a.txt"] }]), none);
});

test("cd asks the server whether the directory is there", async () => {
  const cd = async (cwd, to) => (await fetch(`${base}/shljs/cd`, { method: "POST", headers: JSON_TYPE, body: JSON.stringify({ cwd, dir: to }) })).json();
  assert.deepEqual(await cd("/", "sub"), { cwd: "/sub" });
  assert.deepEqual(await cd("/sub", ".."), { cwd: "/" });
  // ".." stops at "/" in an absolute path too (M1's review, shima3/shljs#53).
  assert.deepEqual(await cd("/", ".."), { cwd: "/" });
  assert.deepEqual(await cd("/sub", "/../sub"), { cwd: "/sub" });
  assert.deepEqual(await cd("/", "none"), { error: "No such file or directory" });
  assert.deepEqual(await cd("/", "a.txt"), { error: "Not a directory" });
});

test("a .shljs page is transpiled for the browser runtime", async () => {
  const js = await (await fetch(`${base}/page.shljs`)).text();
  assert.match(js, /from "\/shljs\/runtime\.js"/);
  assert.match(js, /__shljs\.capture\(/);
  // With a source map whose source is the path of the page (PLAN 5.34).
  const map = JSON.parse(Buffer.from(/sourceMappingURL=data:application\/json;charset=utf-8;base64,(.*)\n$/.exec(js)[1], "base64").toString("utf8"));
  assert.deepEqual(map.sources, ["/page.shljs"]);
  const runtime = await fetch(`${base}/shljs/runtime.js`);
  assert.equal(runtime.status, 200);
  assert.equal((await fetch(`${base}/../data/a.txt`)).status, 404);
});

// A request with these headers, by node:http, which lets Host be set.
function raw(method, path, headers, data = "", to = base) {
  return new Promise((resolve, reject) => {
    const req = request(`${to}${path}`, { method, headers }, (res) => {
      let text = "";
      res.on("data", (c) => { text += c; });
      res.on("end", () => resolve({ status: res.statusCode, text }));
    });
    req.on("error", reject);
    req.end(data);
  });
}

test("the server answers only its own pages (M1's review, shima3/shljs#53)", async () => {
  const port = server.address().port;
  const body = JSON.stringify({ file: "page.shljs", line: 8, cwd: "/", stages: [{ item: 0, stage: 0, words: ["printf", "x"], redirs: [{ k: 0, target: "a.txt" }] }] });
  const before = readFileSync(join(dir, "data", "a.txt"), "utf8");
  // Another site: a POST of text/plain needs no preflight.
  assert.equal((await raw("POST", "/shljs/run", { "content-type": "text/plain", origin: "http://evil.example" }, body)).status, 403);
  assert.equal((await raw("POST", "/shljs/run", { "content-type": "text/plain" }, body)).status, 415);
  assert.equal((await raw("POST", "/shljs/cd", { "content-type": "text/plain" }, JSON.stringify({ cwd: "/", dir: "sub" }))).status, 415);
  // DNS rebinding: a name of the attacker that points to 127.0.0.1.
  assert.equal((await raw("POST", "/shljs/run", { ...JSON_TYPE, host: `evil.example:${port}` }, body)).status, 403);
  assert.equal((await raw("GET", "/shljs/env", { host: `evil.example:${port}` })).status, 403);
  assert.equal(readFileSync(join(dir, "data", "a.txt"), "utf8"), before);
  // Each refused name is told once (PLAN 5.28).
  assert.deepEqual(refusedNames, [`evil.example:${port}`]);
  // The pages of the server itself.
  assert.equal((await raw("GET", "/shljs/env", { host: `localhost:${port}`, origin: `http://localhost:${port}` })).status, 200);
  assert.equal((await raw("POST", "/shljs/cd", { ...JSON_TYPE, origin: `http://127.0.0.1:${port}` }, JSON.stringify({ cwd: "/", dir: "sub" }))).status, 200);
});

// The names of hosts and origins (PLAN 5.28), on servers of their own.
test("the server answers the names of hosts, from their origins (PLAN 5.28)", async () => {
  const start = async (opts) => {
    const s = serve({ web: join(dir, "web"), root: join(dir, "data"), allow: [], port: 0, refused: () => {}, ...opts });
    await new Promise((resolve) => s.once("listening", resolve));
    return [s, `http://127.0.0.1:${s.address().port}`];
  };
  const [s1, to1] = await start({ hosts: ["board.example", "Board-PC:8080"] });
  const [s2, to2] = await start({ hosts: ["board.example"], origins: ["https://board.example"] });
  try {
    const port = s1.address().port;
    const env = (to, headers) => raw("GET", "/shljs/env", headers, "", to).then((r) => r.status);
    assert.equal(await env(to1, { host: "board.example" }), 200);
    assert.equal(await env(to1, { host: "board.example", origin: "https://board.example" }), 200);
    assert.equal(await env(to1, { host: "board-pc:8080", origin: "http://board-pc:8080" }), 200);
    assert.equal(await env(to1, { host: "BOARD-pc:8080" }), 200);
    assert.equal(await env(to1, { host: "board-pc" }), 403);
    assert.equal(await env(to1, { host: "board.example", origin: "http://evil.example" }), 403);
    assert.equal(await env(to1, { host: "evil.example" }), 403);
    // The names of this machine stay.
    assert.equal(await env(to1, { host: `localhost:${port}`, origin: `http://127.0.0.1:${port}` }), 200);
    // origins, when written, are the only origins of hosts.
    assert.equal(await env(to2, { host: "board.example", origin: "https://board.example" }), 200);
    assert.equal(await env(to2, { host: "board.example", origin: "http://board.example" }), 403);
  } finally {
    s1.close();
    s2.close();
  }
});

// Where to listen (PLAN 5.28): servers of their own, which answer the
// address that the connection came to.
test("the server listens where listen says, and answers its addresses (PLAN 5.28)", async () => {
  const lan = Object.values(networkInterfaces()).flat().find((i) => i.family === "IPv4" && !i.internal)?.address;
  const servers = serve({ web: join(dir, "web"), root: join(dir, "data"), allow: [], refused: () => {}, listen: [{ host: "127.0.0.1", port: 0 }, { host: "0.0.0.0", port: 0 }] });
  try {
    assert.equal(servers.length, 2);
    await Promise.all(servers.map((s) => new Promise((resolve) => s.once("listening", resolve))));
    const [p1, p2] = servers.map((s) => s.address().port);
    assert.notEqual(p1, p2);
    const env = (to, headers = {}) => raw("GET", "/shljs/env", headers, "", to).then((r) => r.status);
    assert.equal(await env(`http://127.0.0.1:${p1}`), 200);
    assert.equal(await env(`http://127.0.0.1:${p2}`, { origin: `http://localhost:${p2}` }), 200);
    // The name of the other server's port is not this one's.
    assert.equal(await env(`http://127.0.0.1:${p1}`, { host: `127.0.0.1:${p2}` }), 403);
    if (lan) {
      assert.equal(await env(`http://${lan}:${p2}`, { origin: `http://${lan}:${p2}` }), 200);
      assert.equal(await env(`http://${lan}:${p2}`, { host: `evil.example:${p2}` }), 403);
      assert.equal(await env(`http://${lan}:${p2}`, { origin: "http://evil.example" }), 403);
    }
  } finally {
    for (const s of servers) s.close();
  }
});

// The limits of the requests (PLAN 5.27), on servers of their own. The
// clients are told apart by X-Forwarded-For, which these servers trust.
// Nothing here depends on the time that a command takes (#91, where a page's
// tail -f took longer than 300 ms to end on Windows once): a command that
// is not stopped makes the test run until its timeout.
test("the limits of the requests that run commands (PLAN 5.27)", { timeout: 60000 }, async () => {
  mkdirSync(join(dir, "web-limits"));
  writeFileSync(join(dir, "web-limits", "page.shljs"), ["$ sleep 1", "$ printf x >> ${file}", "$ printf x > ${file}", "$ tail -n 1 -f ${file}", "$ sh -c 'tail -n 0 -f tail.txt; echo late'"].join("\n") + "\n");
  const start = async (limits) => {
    const s = serve({ web: join(dir, "web-limits"), root: join(dir, "data"), allow: ["sleep", "printf", "tail", "sh"], limits, port: 0 });
    await new Promise((resolve) => s.once("listening", resolve));
    return s;
  };
  // open() returns when the head of the answer has come. The server counts a
  // request before it runs it, and sends the head with the first line, so
  // the request counts from then on, and no test waits a time for it. end is
  // a promise of the last line.
  const open = async (s, line, words, { client = "10.0.0.1", redirs = [], signal } = {}) => {
    const res = await fetch(`http://127.0.0.1:${s.address().port}/shljs/run`, {
      method: "POST",
      signal,
      headers: { ...JSON_TYPE, "x-forwarded-for": `1.2.3.4, ${client}` },
      body: JSON.stringify({ file: "page.shljs", line, cwd: "/", stages: [{ item: 0, stage: 0, words, redirs }] }),
    });
    const end = res.text().then((t) => t.split("\n").filter(Boolean).map((l) => JSON.parse(l)).at(-1).end);
    return { status: res.status, retry: res.headers.get("retry-after"), end };
  };
  const ask = async (...xs) => {
    const r = await open(...xs);
    return { ...r, end: await r.end };
  };
  // A request whose page has gone counts until its commands have ended,
  // which takes longer on Windows (taskkill): ask until the server runs it,
  // instead of waiting a time (#91, where 300 ms was too short once). A
  // refused request runs nothing. printf x > small.txt, again and again,
  // leaves small.txt as it was.
  const small = (client) => ({ client, redirs: [{ k: 0, target: "small.txt" }] });
  const whenFree = async (s, client = "10.0.0.1") => {
    const t0 = Date.now();
    for (;;) {
      const r = await ask(s, 3, ["printf", "x"], small(client));
      if (!r.end.denied || Date.now() - t0 > 20000) return r;
      await new Promise((ok) => setTimeout(ok, 50));
    }
  };
  // tail -n 1 -f prints the line of tail.txt at once, so that open() returns,
  // and then runs until its page goes.
  writeFileSync(join(dir, "data", "tail.txt"), "x\n");
  const tailOf = (s, client, signal) => open(s, 4, ["tail", "-n", "1", "-f", "tail.txt"], { client, signal });

  const a = await start({ running: 2, runningPerClient: 1, fileSize: 20, trustProxy: true });
  try {
    // The requests running: one for a client, two in all. The client is the
    // last address of X-Forwarded-For, not the first (which it can write).
    // tail -f runs until its page goes, so they are still running when the
    // next requests come, however slow the machine is.
    const pages = new AbortController();
    const first = await tailOf(a, "10.0.0.1", pages.signal);
    assert.match((await ask(a, 1, ["sleep", "1"], { client: "10.0.0.1" })).end.denied, /as many commands for you/);
    const second = await tailOf(a, "10.0.0.2", pages.signal);
    assert.match((await ask(a, 1, ["sleep", "1"], { client: "10.0.0.3" })).end.denied, /as many commands as it can/);
    pages.abort();
    assert.deepEqual(await Promise.all([first, second].map((r) => r.end.catch((e) => e.name))), ["AbortError", "AbortError"]);
    // A request that has ended counts no more.
    assert.deepEqual((await whenFree(a, "10.0.0.1")).end, { status: 0 });
    assert.deepEqual((await whenFree(a, "10.0.0.2")).end, { status: 0 });
    // A request runs until its commands end: sleep 1 ends with a status of 0.
    assert.deepEqual((await ask(a, 1, ["sleep", "1"], { client: "10.0.0.3" })).end, { status: 0 });
    // >> to a file as large as fileSize is refused; > empties it first.
    writeFileSync(join(dir, "data", "large.txt"), "x".repeat(20));
    assert.match((await ask(a, 2, ["printf", "x"], { redirs: [{ k: 0, target: "large.txt" }] })).end.denied, /as large as the server lets it be \(20 bytes\)/);
    assert.deepEqual((await ask(a, 2, ["printf", "x"], { redirs: [{ k: 0, target: "small.txt" }] })).end, { status: 0 });
    assert.deepEqual((await ask(a, 3, ["printf", "x"], { redirs: [{ k: 0, target: "large.txt" }] })).end, { status: 0 });
    assert.equal(readFileSync(join(dir, "data", "large.txt"), "utf8"), "x");
    // A page that goes stops its commands (PLAN 5.27): tail -f on a file
    // that does not grow ends, and counts no more (S9's review, #68).
    const page = new AbortController();
    const watching = await tailOf(a, "10.0.0.1", page.signal);
    assert.match((await ask(a, 3, ["printf", "x"], small("10.0.0.1"))).end.denied, /as many commands for you/);
    page.abort();
    assert.equal(await watching.end.catch((e) => e.name), "AbortError");
    assert.deepEqual((await whenFree(a)).end, { status: 0 });
  } finally {
    a.close();
  }

  // maxTime: the commands of a request get SIGTERM after it. tail -f does
  // not end by itself, so that it has ended shows that it was stopped,
  // however slow the machine is.
  const c = await start({ maxTime: 300 });
  try {
    const end = (await ask(c, 4, ["tail", "-n", "1", "-f", "tail.txt"])).end;
    // On Windows, taskkill ends it with a status of its own.
    if (windows) assert.notEqual(end.status, 0);
    else assert.equal(end.signal, "SIGTERM");
    // The commands that a command started stop with it (S9's review, #69):
    // the tail -f that sh started does not keep the output open.
    const late = await ask(c, 5, ["sh", "-c", "tail -n 0 -f tail.txt; echo late"]);
    assert.notEqual(late.end.status, 0);
  } finally {
    c.close();
  }

  // Requests a second: 2 at once, then one in 100 seconds, so that the
  // bucket does not fill again while the test runs; too many get 429.
  const b = await start({ ratePerClient: 0.01, burstPerClient: 2 });
  try {
    assert.equal((await ask(b, 3, ["printf", "x"], small("10.0.0.1"))).status, 200);
    assert.equal((await ask(b, 3, ["printf", "x"], small("10.0.0.1"))).status, 200);
    const third = await ask(b, 3, ["printf", "x"], small("10.0.0.1"));
    assert.equal(third.status, 429);
    assert.ok(Number(third.retry) >= 1 && Number(third.retry) <= 100, `Retry-After: ${third.retry}`);
    assert.equal((await ask(b, 3, ["printf", "x"], small("10.0.0.9"))).status, 429, "X-Forwarded-For is not trusted unless trustProxy");
  } finally {
    b.close();
  }
});

// When the server's process gets SIGTERM, the commands that it runs stop
// (S9's review, shima3/shljs#69): they are process groups of their own. Not
// on Windows, where a process ends at once on SIGTERM, without its handler,
// and ps is another (S9's review, #69).
test("the commands stop when the server ends (PLAN 5.27)", { skip: windows && "SIGTERM ends a process at once on Windows" }, async () => {
  // A page of its own, so that the test runs alone too (S9's review, #70).
  mkdirSync(join(dir, "web-exit"));
  writeFileSync(join(dir, "web-exit", "page.shljs"), "$ tail -n 0 -f ${file}\n");
  const script = join(dir, "serve.mjs");
  writeFileSync(script, `import { serve } from ${JSON.stringify(new URL("../src/server.js", import.meta.url).href)};
const s = serve({ web: ${JSON.stringify(join(dir, "web-exit"))}, root: ${JSON.stringify(join(dir, "data"))}, allow: ["tail"], port: 0 });
s.on("listening", () => console.log(s.address().port));
`);
  const child = spawn(process.execPath, [script], { stdio: ["ignore", "pipe", "inherit"] });
  try {
    const port = await new Promise((ok) => child.stdout.once("data", (d) => ok(Number(String(d).trim()))));
    writeFileSync(join(dir, "data", "exit-watch.txt"), "");
    // The tail -f of this test, by its whole command.
    const tails = () => spawnSync("ps", ["-axo", "pid=,command="], { encoding: "utf8" }).stdout.split("\n").filter((l) => / tail -n 0 -f exit-watch\.txt$/.test(l)).join("\n");
    const watching = fetch(`http://127.0.0.1:${port}/shljs/run`, {
      method: "POST",
      headers: JSON_TYPE,
      body: JSON.stringify({ file: "page.shljs", line: 1, cwd: "/", stages: [{ item: 0, stage: 0, words: ["tail", "-n", "0", "-f", "exit-watch.txt"] }] }),
    }).then((r) => r.text(), () => null);
    await new Promise((ok) => setTimeout(ok, 500));
    assert.notEqual(tails(), "");
    child.kill("SIGTERM");
    await new Promise((ok) => child.once("exit", ok));
    await watching;
    await new Promise((ok) => setTimeout(ok, 300));
    assert.equal(tails(), "");
  } finally {
    child.kill();
  }
});
