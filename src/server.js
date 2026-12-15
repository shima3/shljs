// The server of the browser runtime, a prototype (docs/PLAN-ja.md 5.24): it
// serves the pages, transpiles the .shljs files that they load, and runs
// the external commands that the pages ask for. The page code runs in the
// browser; only strings to and from external commands cross the network
// (PLAN 5.14).
//
// The server cannot trust the page code (PLAN 5.14): it checks every request
// by itself, against the names in allow, root and the names of takeEnv. It
// runs only the command lines of the .shljs files in web (PLAN 5.26): the
// words that are written there, and the values of the ${...} in them. What
// goes in those values is not checked, nor is there authentication, so the
// prototype listens on 127.0.0.1 only, and answers only its own pages: the
// Host must be the
// server's (against DNS rebinding), the Origin, if any, too, and a POST
// must be application/json, which other sites cannot send without asking
// first (M1's review, shima3/shljs#53).

import { createServer } from "node:http";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { constants, devNull } from "node:os";
import { extname, join, normalize, posix, relative, resolve, sep } from "node:path";
import { assign, builtin, DataStream, run, ShellError, stoppable, v, version } from "./runtime.js";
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
// - limits: the limits of the requests to run commands (PLAN 5.27), each
//   in place of the one in LIMITS; null for none.
// - port (8080) and host ("127.0.0.1"), or listen: [{ host, port }, ...],
//   where to listen (PLAN 5.28). With listen, serve gives back the
//   servers, one for each; else the server.
// - hosts and origins: the other names of Host and Origin to answer
//   (PLAN 5.28).
// - refused(host): called once for each name of Host that was refused;
//   by default, a line on the standard error.
export function serve({ web, root, allow, showEnv = [], takeEnv = [], limits = {}, port = 8080, host = "127.0.0.1", listen, hosts = [], origins, refused = refusedName }) {
  const limit = limits === null ? null : { ...LIMITS, ...limits };
  web = resolve(web);
  root = resolve(root);
  const allowed = new Set(allow);
  const takes = new Set(takeEnv);
  const templates = commandTemplates(web);

  // The requests running, in all and by client, and the token bucket of
  // each client (PLAN 5.27).
  let running = 0;
  const runningBy = new Map();
  const buckets = new Map();
  // The client that sent req: its address, or behind a proxy that the
  // settings trust, the address that the proxy added last to
  // X-Forwarded-For (the ones before it, the client can write itself).
  const clientOf = (req) => {
    const forwarded = limit?.trustProxy ? req.headers["x-forwarded-for"] : undefined;
    return typeof forwarded === "string" && forwarded.trim() ? forwarded.split(",").at(-1).trim() : req.socket.remoteAddress;
  };
  // Takes a token of the client's bucket: 0 if there was one, else the
  // seconds until there is one.
  const take = (client) => {
    const now = Date.now();
    if (buckets.size > 10000) {
      const full = (limit.burstPerClient / limit.ratePerClient) * 1000;
      for (const [c, b] of buckets) if (now - b.at > full) buckets.delete(c);
    }
    const b = buckets.get(client) ?? { tokens: limit.burstPerClient, at: now };
    b.tokens = Math.min(limit.burstPerClient, b.tokens + ((now - b.at) / 1000) * limit.ratePerClient);
    b.at = now;
    buckets.set(client, b);
    if (b.tokens >= 1) {
      b.tokens -= 1;
      return 0;
    }
    return Math.max(1, Math.ceil((1 - b.tokens) / limit.ratePerClient));
  };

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

  // The names by which the pages reach the server (PLAN 5.28): those of
  // this machine, the address that the connection came to (a browser that
  // opened an address typed it: no DNS rebinding), and hosts, as Host has
  // them. The pages come from http:// of the first two, and from origins,
  // or else from http:// and https:// of hosts. The names are compared in
  // lower case, as the browsers send them (S9's review, shima3/shljs#72).
  const names = hosts.map((h) => h.toLowerCase());
  const local = (req) => {
    const p = req.socket.localPort;
    const a = (req.socket.localAddress ?? "").replace(/^::ffff:/, "");
    return [`127.0.0.1:${p}`, `localhost:${p}`, `[::1]:${p}`, a.includes(":") ? `[${a}]:${p}` : `${a}:${p}`];
  };
  const fromHosts = origins?.map((o) => o.toLowerCase()) ?? names.flatMap((h) => [`http://${h}`, `https://${h}`]);
  const refusedOnce = new Set();
  const handle = async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const ours = local(req);
    const host = req.headers.host?.toLowerCase();
    if (!ours.includes(host) && !names.includes(host)) {
      if (host && !refusedOnce.has(host) && refusedOnce.size < 100) {
        refusedOnce.add(host);
        refused(host);
      }
      return send(res, 403, "text/plain", "forbidden: an unknown host\n");
    }
    const origin = req.headers.origin?.toLowerCase();
    if (origin !== undefined && !fromHosts.includes(origin) && !ours.some((h) => origin === `http://${h}`)) return send(res, 403, "text/plain", "forbidden: another origin\n");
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
        return json(res, 200, { env, cwd: "/", takeEnv: [...takes], version });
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
  };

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
        // With a source map, for the developer tools (PLAN 5.34).
        const js = transpile(text.toString("utf8"), { file: rel.slice(1), runtimeUrl: RUNTIME_PATH, browser: true, sourceUrl: rel });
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
    const client = clientOf(req);
    // Too fast: the page waits and sends it again (PLAN 5.27).
    const wait = limit ? take(client) : 0;
    if (wait > 0) {
      res.writeHead(429, { "content-type": "application/json", "cache-control": "no-store", "retry-after": String(wait) });
      return res.end(JSON.stringify({ end: { denied: "too many requests" } }));
    }
    const r = await body(req);
    const bad = (why) => json(res, 200, { end: { denied: why } });
    const dir = dirOf(r.cwd);
    if (!dir) return bad(`no such directory: ${r.cwd}`);
    if (!Array.isArray(r.stages) || r.stages.length === 0) return bad("no commands");
    // The words and redirections from the templates of the line (PLAN 5.26).
    const asked = (templates.get(`${r.file}:${r.line}`) ?? []).map((t) => fromTemplate(t, r.stages)).find(Boolean);
    if (!asked) return bad(`${r.file}:${r.line}: no command line of the pages there has these commands`);
    const env = r.env ?? {};
    for (const [n, x] of Object.entries(env)) {
      if (!takes.has(n) || typeof x !== "string") return bad(`the server does not take the environment variable ${n}`);
    }
    const out = new DataStream();
    const err = new DataStream();
    const stages = [];
    for (const [k, s] of asked.entries()) {
      const words = s.words;
      if (!allowed.has(words[0])) return bad(`${words[0]}: the server does not run this command`);
      const redirs = [];
      const ops = new Set();
      for (const x of s.redirs) {
        if (x.op === ">&") {
          redirs.push({ fd: 2, op: ">&" });
        } else {
          const p = typeof x.target === "string" ? inRoot(shown(dir), x.target) : null;
          if (!p) return bad(`${x.target}: the server does not let a command use this file`);
          // Only >> (PLAN 5.27): > empties the file first.
          if (x.op === ">>" && limit && sizeOf(p) >= limit.fileSize) return bad(`${x.target}: the file is as large as the server lets it be (${limit.fileSize} bytes)`);
          redirs.push({ fd: x.fd, op: x.op, target: p });
        }
        ops.add(x.op === ">&" ? 2 : x.fd);
      }
      // The output of the last command and the standard error of each come
      // back to the browser, unless redirected (before `2>&1`, so that it
      // goes with the output).
      const last = k === asked.length - 1;
      if (last && !ops.has(1)) redirs.unshift({ fd: 1, op: ">", target: v(out) });
      // No input from the server's own (PLAN 5.26): the page sends none.
      if (k === 0 && !ops.has(0)) redirs.unshift({ fd: 0, op: "<", target: devNull });
      if (!ops.has(2)) redirs.push({ fd: 2, op: ">", target: v(err) });
      // env -C runs it in the page's directory, with the page's variables.
      const pre = [builtin("env"), "-C", dir, ...Object.entries(env).map(([n, x]) => assign(n, x))];
      stages.push([[...pre, ...words], redirs]);
    }
    // A request counts until its commands end (PLAN 5.27), which the server
    // stops when the page has gone: else a command that does not write, as
    // tail -f on a file that does not grow, would go on until it wrote and
    // got SIGPIPE.
    if (limit && running >= limit.running) return bad("the server runs as many commands as it can now");
    if (limit && (runningBy.get(client) ?? 0) >= limit.runningPerClient) return bad("the server runs as many commands for you as it can now");
    running++;
    runningBy.set(client, (runningBy.get(client) ?? 0) + 1);
    const done = () => {
      running--;
      const n = runningBy.get(client) - 1;
      if (n > 0) runningBy.set(client, n);
      else runningBy.delete(client);
    };
    res.writeHead(200, { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" });
    // The browser stopped reading, or the page went away: the commands get
    // SIGTERM (PLAN 5.27), as after maxTime.
    const stop = new AbortController();
    stops.add(stop);
    res.on("close", () => { out.cancel(); err.cancel(); stop.abort(); });
    const timer = limit?.maxTime ? setTimeout(() => stop.abort(), limit.maxTime) : null;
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
      await stoppable(stop.signal, () => run(r.file ?? "<page>", r.line ?? 0, words, redirs, rest));
      end = { status: 0 };
    } catch (e) {
      if (e instanceof ShellError) end = { status: e.status, signal: e.signal, statuses: e.statuses, message: e.message };
      else end = { error: e.message };
    } finally {
      clearTimeout(timer);
      stops.delete(stop);
      done();
    }
    out.close();
    err.close();
    await Promise.all(relaying).catch(() => {});
    await put({ end });
    res.end();
  }

  stopOnExit();
  const servers = (listen ?? [{ host, port }]).map((l) => createServer(handle).listen(l.port, l.host));
  return listen ? servers : servers[0];
}

function refusedName(host) {
  process.stderr.write(`shljs/server: refused a page that opened the server by the name ${host}\n`);
}

// The requests running on the servers, by their AbortControllers. When the
// process ends, or gets SIGINT, SIGTERM or SIGHUP, their commands are
// stopped first (PLAN 5.27): they are process groups of their own, which
// Ctrl-C at the terminal does not reach, and a tail -f on a file that does
// not grow would run on (S9's review, shima3/shljs#69).
const stops = new Set();
let stopping = false;
function stopOnExit() {
  if (stopping) return;
  stopping = true;
  const stopAll = () => { for (const s of stops) s.abort(); };
  process.on("exit", stopAll);
  for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    process.on(sig, () => {
      stopAll();
      process.exit(128 + constants.signals[sig]);
    });
  }
}

// The limits of serve() (PLAN 5.27): the requests running in all and from a
// client, the requests that a client may send in a second and at once, the
// size of a file that >> may add to, and the time (ms) after which the
// commands of a request are stopped (null: none, for tail -f).
const LIMITS = { running: 64, runningPerClient: 8, ratePerClient: 50, burstPerClient: 100, fileSize: 10 * 1024 * 1024, maxTime: null, trustProxy: false };

const sizeOf = (p) => {
  try {
    return statSync(p).size;
  } catch {
    return 0;
  }
};

// The templates of the command lines of the .shljs files under web (PLAN
// 5.26), by "file:line" (file as the page names it, from web, with "/").
// A file that does not transpile has none.
function commandTemplates(web) {
  const all = new Map();
  for (const e of readdirSync(web, { recursive: true, withFileTypes: true })) {
    if (!e.isFile() || !e.name.endsWith(".shljs")) continue;
    const path = join(e.parentPath, e.name);
    const file = relative(web, path).split(sep).join("/");
    const found = [];
    try {
      transpile(readFileSync(path, "utf8"), { file, runtimeUrl: RUNTIME_PATH, templates: found, browser: true });
    } catch {
      continue;
    }
    for (const t of found) {
      const key = `${file}:${t.line}`;
      all.set(key, [...(all.get(key) ?? []), t]);
    }
  }
  return all;
}

// The stages that a page asks for, from the template t of a command line
// (PLAN 5.26): [{words, redirs}], or null if they are not of t. Each stage
// asked is {item, stage, words, redirs}: the pipeline in the line and the
// stage in it, each following the one before; the value of each word of the
// template, the written word itself, a string or an array of strings for a
// hole; and its file redirections, by k, their place in the template, with
// the target for a hole. Of those of the template, only one to a hole may be
// left out.
function fromTemplate(t, asked) {
  const out = [];
  for (const [n, a] of asked.entries()) {
    if (a === null || typeof a !== "object") return null;
    const item = t.items[asked[0].item];
    const s = Number.isInteger(asked[0].stage) && Number.isInteger(asked[0].item) && a.item === asked[0].item && a.stage === asked[0].stage + n ? item?.[a.stage] : null;
    if (!s || !Array.isArray(a.words) || a.words.length !== s.words.length) return null;
    const words = [];
    for (const [k, w] of s.words.entries()) {
      const x = a.words[k];
      if (w.lit !== undefined) {
        if (x !== w.lit) return null;
        words.push(w.lit);
      } else if (typeof x === "string") {
        words.push(x);
      } else if (Array.isArray(x) && x.every((y) => typeof y === "string")) {
        words.push(...x);
      } else {
        return null;
      }
    }
    if (words.length === 0) return null;
    const redirs = [];
    const used = new Set();
    for (const x of a.redirs ?? []) {
      const r = s.redirs[x?.k];
      if (!r || r.page || used.has(x.k)) return null;
      used.add(x.k);
      if (r.op === ">&") redirs.push({ fd: 2, op: ">&" });
      else redirs.push({ fd: r.fd, op: r.op, target: r.lit ?? x.target });
    }
    // A redirection written with its file, and 2>&1, cannot be left out
    // (S9's review, shima3/shljs#66): else the output of `cat secret >> f`
    // would come to the page. One to ${...} may stay in the page, to a
    // data stream.
    if (s.redirs.some((r, k) => !r.page && !r.hole && !used.has(k))) return null;
    out.push({ words, redirs });
  }
  return out;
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
