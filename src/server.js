// The server of the browser runtime, a prototype (docs/PLAN-ja.md 5.24): it
// serves the pages, transpiles the .shljs files that they load, and runs
// the external commands that the pages ask for. The page code runs in the
// browser; only strings to and from external commands cross the network
// (PLAN 5.14).
//
// The server cannot trust the page code (PLAN 5.14): it checks every request
// by itself, against the names in allow, root and the names of takeEnv. The
// arguments of a command are not checked, so the prototype listens on
// 127.0.0.1 only, and answers only its own pages: the Host must be the
// server's (against DNS rebinding), the Origin, if any, too, and a POST
// must be application/json, which other sites cannot send without asking
// first (M1's review, shima3/shljs#53).

import { createServer } from "node:http";
import { readFileSync, statSync } from "node:fs";
import { extname, join, normalize, posix, resolve, sep } from "node:path";
import { assign, builtin, DataStream, run, ShellError, v } from "./runtime.js";
import { transpile } from "./transpile.js";

const browserRuntime = new URL("./browser/runtime.js", import.meta.url);
const RUNTIME_PATH = "/shljs/runtime.js";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

// options:
// - web: the folder of the pages (index.html, .shljs, ...).
// - root: the folder where the commands run; the page sees it as "/".
// - allow: the names of the external commands that the pages may run.
// - showEnv: the names of the environment variables that the page gets.
// - takeEnv: the names that the page may set for its commands.
// - port (8080) and host ("127.0.0.1").
export function serve({ web, root, allow, showEnv = [], takeEnv = [], port = 8080, host = "127.0.0.1" }) {
  web = resolve(web);
  root = resolve(root);
  const allowed = new Set(allow);
  const takes = new Set(takeEnv);

  // A path that the page wrote (relative to its directory dir, or from "/"
  // as root) as a path on the server, or null if it goes out of root.
  // ".." does not go above "/", as in a chroot, for a relative path and an
  // absolute one alike.
  const inRoot = (dir, path) => {
    const p = normalize(join(root, posix.normalize(path.startsWith("/") ? path : posix.join(dir, path))));
    return p === root || p.startsWith(root + sep) ? p : null;
  };
  // A directory of the page ("/" is root) as a path on the server.
  const dirOf = (dir) => {
    if (typeof dir !== "string" || !dir.startsWith("/")) return null;
    const p = inRoot("/", dir);
    try {
      return p && statSync(p).isDirectory() ? p : null;
    } catch {
      return null;
    }
  };
  // A path on the server, under root, as the page sees it.
  const shown = (p) => (p === root ? "/" : p.slice(root.length).split(sep).join("/"));

  // The names by which the pages reach the server.
  const hosts = () => {
    const p = server.address().port;
    return [`127.0.0.1:${p}`, `localhost:${p}`, `[::1]:${p}`];
  };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const known = hosts();
    if (!known.includes(req.headers.host)) return send(res, 403, "text/plain", "forbidden: an unknown host\n");
    const origin = req.headers.origin;
    if (origin !== undefined && !known.some((h) => origin === `http://${h}`)) return send(res, 403, "text/plain", "forbidden: another origin\n");
    if (req.method === "POST" && !/^application\/json\s*(;|$)/i.test(req.headers["content-type"] ?? "")) {
      return send(res, 415, "text/plain", "a request must be application/json\n");
    }
    try {
      if (req.method === "GET" && url.pathname === RUNTIME_PATH) {
        return send(res, 200, TYPES[".js"], readFileSync(browserRuntime));
      }
      if (req.method === "GET" && url.pathname === "/shljs/env") {
        const env = {};
        for (const n of showEnv) if (process.env[n] !== undefined) env[n] = process.env[n];
        return json(res, 200, { env, cwd: "/", takeEnv: [...takes] });
      }
      if (req.method === "POST" && url.pathname === "/shljs/cd") {
        const { cwd, dir } = await body(req);
        const here = dirOf(cwd);
        if (!here || typeof dir !== "string") return json(res, 400, { error: "a bad request" });
        const p = inRoot(shown(here), dir);
        let why = null;
        try {
          if (!p) why = "Permission denied";
          else if (!statSync(p).isDirectory()) why = "Not a directory";
        } catch (e) {
          why = { ENOENT: "No such file or directory", ENOTDIR: "Not a directory" }[e.code] ?? e.message;
        }
        return json(res, 200, why ? { error: why } : { cwd: shown(p) });
      }
      if (req.method === "POST" && url.pathname === "/shljs/run") {
        return await runRequest(req, res);
      }
      if (req.method === "GET") return serveFile(url.pathname, res);
      send(res, 405, "text/plain", "method not allowed\n");
    } catch (e) {
      if (!res.headersSent) send(res, 500, "text/plain", `${e.message}\n`);
      else res.end();
    }
  });

  // Serves a file of web: a .shljs file transpiled, for the browser runtime.
  function serveFile(pathname, res) {
    const rel = decodeURIComponent(pathname === "/" ? "/index.html" : pathname);
    const p = normalize(join(web, rel));
    if (p !== web && !p.startsWith(web + sep)) return send(res, 403, "text/plain", "forbidden\n");
    let text;
    try {
      text = readFileSync(p);
    } catch {
      return send(res, 404, "text/plain", "not found\n");
    }
    if (p.endsWith(".shljs")) {
      try {
        const js = transpile(text.toString("utf8"), { file: rel.slice(1), runtimeUrl: RUNTIME_PATH });
        return send(res, 200, TYPES[".js"], js);
      } catch (e) {
        // The page shows it in the console, as an error of the module.
        return send(res, 200, TYPES[".js"], `throw new SyntaxError(${JSON.stringify(`shljs: ${e.message}`)});\n`);
      }
    }
    send(res, 200, TYPES[extname(p)] ?? "application/octet-stream", text);
  }

  // Runs the external commands of a part of a pipeline, as the page asks:
  // {file, line, stages: [{words, redirs}], env, cwd}. The answer is a JSON
  // value on each line: {out}, {err}, then {end}.
  async function runRequest(req, res) {
    const r = await body(req);
    const bad = (why) => json(res, 200, { end: { denied: why } });
    const dir = dirOf(r.cwd);
    if (!dir) return bad(`no such directory: ${r.cwd}`);
    if (!Array.isArray(r.stages) || r.stages.length === 0) return bad("no commands");
    const env = r.env ?? {};
    for (const [n, x] of Object.entries(env)) {
      if (!takes.has(n) || typeof x !== "string") return bad(`the server does not take the environment variable ${n}`);
    }
    const out = new DataStream();
    const err = new DataStream();
    const stages = [];
    for (const [k, s] of r.stages.entries()) {
      const words = s.words;
      if (!Array.isArray(words) || words.length === 0 || !words.every((w) => typeof w === "string")) return bad("bad words");
      if (!allowed.has(words[0])) return bad(`${words[0]}: the server does not run this command`);
      const redirs = [];
      const ops = new Set();
      for (const x of s.redirs ?? []) {
        if (![0, 1, 2].includes(x.fd) || !["<", ">", ">>", ">&"].includes(x.op) || (x.op === ">&" && x.fd !== 2)) return bad("bad redirection");
        if (x.op === ">&") {
          redirs.push({ fd: 2, op: ">&" });
        } else {
          const p = typeof x.target === "string" ? inRoot(shown(dir), x.target) : null;
          if (!p) return bad(`${x.target}: the server does not let a command use this file`);
          redirs.push({ fd: x.fd, op: x.op, target: p });
        }
        ops.add(x.op === ">&" ? 2 : x.fd);
      }
      // The output of the last command and the standard error of each come
      // back to the browser, unless redirected (before `2>&1`, so that it
      // goes with the output).
      const last = k === r.stages.length - 1;
      if (last && !ops.has(1)) redirs.unshift({ fd: 1, op: ">", target: v(out) });
      if (!ops.has(2)) redirs.push({ fd: 2, op: ">", target: v(err) });
      // env -C runs it in the page's directory, with the page's variables.
      const pre = [builtin("env"), "-C", dir, ...Object.entries(env).map(([n, x]) => assign(n, x))];
      stages.push([[...pre, ...words], redirs]);
    }
    res.writeHead(200, { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" });
    // The browser stopped reading, or the page went away: the commands get
    // SIGPIPE when they write again.
    res.on("close", () => { out.cancel(); err.cancel(); });
    const put = async (x) => {
      if (res.destroyed) return;
      if (!res.write(`${JSON.stringify(x)}\n`)) await new Promise((ok) => { res.once("drain", ok); res.once("close", ok); });
    };
    const relay = async (stream, key) => {
      for await (const l of stream) await put({ [key]: l });
    };
    const relaying = [relay(out, "out"), relay(err, "err")];
    let end;
    try {
      const [[words, redirs], ...rest] = stages;
      await run(r.file ?? "<page>", r.line ?? 0, words, redirs, rest);
      end = { status: 0 };
    } catch (e) {
      if (e instanceof ShellError) end = { status: e.status, signal: e.signal, statuses: e.statuses, message: e.message };
      else end = { error: e.message };
    }
    out.close();
    err.close();
    await Promise.all(relaying).catch(() => {});
    await put({ end });
    res.end();
  }

  server.listen(port, host);
  return server;
}

function send(res, status, type, data) {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
  res.end(data);
}

const json = (res, status, x) => send(res, status, "application/json", JSON.stringify(x));

async function body(req) {
  let text = "";
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 1 << 20) throw new Error("the request is too large");
  }
  return JSON.parse(text || "{}");
}
