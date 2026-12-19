// What the tests of every task use: start the app, upload, fetch, make
// images, look for processes.
// The app is the folder in AI_COMPARE_APP, or else the folder above tests/.
// It is started as "node server.js 0 DATA", or, when the folder has
// server.shljs, as "node_modules/.bin/shljs server.shljs 0 DATA", or, when
// it has server.mjs (zx), as "node server.mjs 0 DATA", with a new
// DATA each time (or the DATA given, to start it again on the same files).
import { spawn, execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { randomBytes } from "node:crypto";

export const app = resolve(process.env.AI_COMPARE_APP ?? join(import.meta.dirname, ".."));

// env: the environment of the app, instead of this one (tests/probe, a PATH
// without a command; docs/PLAN-ja.md 5.37).
export async function start(given, { env } = {}) {
  const data = given ?? (await mkdtemp(join(tmpdir(), "ai-compare-")));
  const shljs = existsSync(join(app, "server.shljs"));
  const zx = existsSync(join(app, "server.mjs"));
  const [cmd, args] = shljs
    ? [join(app, "node_modules", ".bin", "shljs"), ["server.shljs", "0", data]]
    : [process.execPath, [zx ? "server.mjs" : "server.js", "0", data]];
  const proc = spawn(cmd, args, { cwd: app, env: env ?? process.env, stdio: ["ignore", "pipe", "pipe"] });
  let err = "";
  proc.stderr.on("data", (b) => (err += b));
  const url = await new Promise((ok, fail) => {
    let out = "";
    const timer = setTimeout(() => fail(new Error(`the app did not start in 10 s\n${err}`)), 10000);
    proc.stdout.on("data", (b) => {
      out += b;
      const m = /listening on (http:\/\/\S+)/.exec(out);
      if (m) {
        clearTimeout(timer);
        ok(m[1]);
      }
    });
    proc.on("exit", (code) => {
      clearTimeout(timer);
      fail(new Error(`the app ended with ${code}\n${err}`));
    });
  });
  proc.stdout.resume();
  return {
    url,
    data,
    proc,
    stderr: () => err,
    // keep: leave DATA, to start the app again on it.
    // The processes that the app started and left (a "tail -f" that the
    // app had no time to stop, say) are stopped too, and the pipes from the
    // app are closed, so that one that such a process holds does not keep
    // the tests from ending (M4's review, shima3/shljs#119).
    async stop({ keep = false } = {}) {
      if (proc.exitCode === null) {
        const left = processesUnder(proc.pid).map((r) => r.pid);
        const ended = new Promise((ok) => proc.once("exit", ok));
        proc.kill();
        await ended;
        for (const pid of left) {
          try {
            process.kill(pid);
          } catch {}
        }
      }
      // A process that outlived its parent is no longer under the app (a
      // "tail -f" left by sh in D10, PLAN 5.37): those whose command line
      // has DATA, a folder of this run only, are stopped too.
      for (const l of execFileSync("ps", ["-A", "-o", "pid=,command="], { encoding: "utf8" }).split("\n")) {
        const m = /^\s*(\d+)\s(.*)$/.exec(l);
        if (m && m[2].includes(data) && Number(m[1]) !== process.pid) {
          try {
            process.kill(Number(m[1]));
          } catch {}
        }
      }
      proc.stdout.destroy();
      proc.stderr.destroy();
      if (!keep) await rm(data, { recursive: true, force: true });
    },
  };
}

export async function upload(s, name, body) {
  const r = await fetch(`${s.url}/files?name=${encodeURIComponent(name)}`, { method: "POST", body });
  return { status: r.status, body: r.status === 201 ? await r.json() : await r.text() };
}

// An image of the size and the format ("png", "jpg", "gif"), from ImageMagick.
export function image(width, height, format = "png") {
  return execFileSync("magick", ["-size", `${width}x${height}`, "gradient:red-blue", `${format}:-`]);
}

// A GIF of two frames.
export function animatedGif(width, height) {
  return execFileSync("magick", [
    "-delay", "10", "-size", `${width}x${height}`, "xc:red", "-size", `${width}x${height}`, "xc:blue", "gif:-",
  ]);
}

// The width and height of a PNG, or null if it is not one.
export function pngSize(buf) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(sig)) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

// A word that no other process has in its command line.
export const token = () => `t${randomBytes(6).toString("hex")}`;

// The command lines of the processes that have the word.
export function processesWith(word) {
  return execFileSync("ps", ["-A", "-o", "command="], { encoding: "utf8" })
    .split("\n")
    .filter((l) => l.includes(word) && !l.includes("ps -A"));
}

// Waits until no process has the word, for at most ms; gives those left.
export async function noProcessesWith(word, ms = 3000) {
  const end = Date.now() + ms;
  for (;;) {
    const left = processesWith(word);
    if (left.length === 0 || Date.now() > end) return left;
    await new Promise((ok) => setTimeout(ok, 100));
  }
}

// Reads the first bytes of a response, then cuts the connection.
export async function readSomeThenCut(url) {
  const ac = new AbortController();
  const r = await fetch(url, { signal: ac.signal });
  const reader = r.body.getReader();
  const first = await reader.read();
  ac.abort();
  await reader.cancel().catch(() => {});
  return { status: r.status, first: first.value };
}

export const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

// The entries of a zip, as { name: content }, from unzip.
export async function unzipped(buf) {
  const { mkdtemp, writeFile, readdir, readFile } = await import("node:fs/promises");
  const dir = await mkdtemp(join(tmpdir(), "ai-compare-zip-"));
  try {
    await writeFile(join(dir, "z.zip"), buf);
    execFileSync("unzip", ["-q", "z.zip", "-d", "out"], { cwd: dir });
    const entries = {};
    for (const n of await readdir(join(dir, "out"))) entries[n] = await readFile(join(dir, "out", n), "utf8");
    return entries;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// A file of n random bytes (that zip cannot make much smaller).
export const noise = (n) => randomBytes(n);

// The processes under pid (its children, theirs, ...), as { pid, command }.
function processesUnder(pid) {
  const rows = execFileSync("ps", ["-A", "-o", "pid=,ppid=,command="], { encoding: "utf8" })
    .split("\n")
    .map((l) => /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(l))
    .filter(Boolean)
    .map(([, p, pp, c]) => ({ pid: Number(p), ppid: Number(pp), command: c }));
  const found = [];
  const todo = [pid];
  while (todo.length > 0) {
    const p = todo.pop();
    for (const r of rows) if (r.ppid === p) {
      found.push(r);
      todo.push(r.pid);
    }
  }
  return found;
}

// The command lines of the processes under pid.
export const descendants = (pid) => processesUnder(pid).map((r) => r.command);

// Waits until no process under the app runs a command of the name, for at
// most ms; gives those left. Each also must not have the word in its
// command line.
export async function stopped(s, command, word, ms = 3000) {
  const re = new RegExp(`(^|/)${command}(\\s|$)`);
  const end = Date.now() + ms;
  for (;;) {
    const left = [...descendants(s.proc.pid).filter((c) => re.test(c)), ...processesWith(word)];
    if (left.length === 0 || Date.now() > end) return left;
    await new Promise((ok) => setTimeout(ok, 100));
  }
}

// Opens a response that goes on (task 4) and reads it a line at a time.
// next(ms) gives the next line, or null if none comes in ms; close() cuts
// the connection.
export async function follow(url) {
  const ac = new AbortController();
  const late = setTimeout(() => ac.abort(new Error(`no status and headers from ${url} in 5 s`)), 5000);
  const r = await fetch(url, { signal: ac.signal }).finally(() => clearTimeout(late));
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  let reading = null;
  return {
    status: r.status,
    type: r.headers.get("content-type"),
    async next(ms = 5000) {
      for (;;) {
        const i = buf.indexOf("\n");
        if (i >= 0) {
          const line = buf.slice(0, i);
          buf = buf.slice(i + 1);
          return line;
        }
        reading ??= reader.read();
        let timer;
        const late = new Promise((ok) => (timer = setTimeout(ok, ms, "timeout")));
        const got = await Promise.race([reading, late]);
        clearTimeout(timer);
        if (got === "timeout") return null;
        reading = null;
        if (got.done) return null;
        buf += got.value;
      }
    },
    async close() {
      ac.abort();
      await reader.cancel().catch(() => {});
    },
  };
}
