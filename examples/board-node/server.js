// The shared drawing board of examples/board, written in plain JavaScript
// for Node.js, without ShlJS, to compare the two. The board is the same
// file, data/board.log, with a segment ("COLOR X0 Y0 X1 Y1"), "stroke" or
// "clear" on each line. The server adds the lines that the pages post, and
// sends every line to every page by Server-Sent Events.
//   node examples/board-node/server.js [[ADDR]:PORT ...]
// It listens where the arguments say, as examples/board does (PLAN 5.28):
// PORT on 127.0.0.1, :PORT on all the addresses, ADDR:PORT on that address
// or name; 8080 if none.
import { createServer } from "node:http";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { isIP } from "node:net";
import { networkInterfaces } from "node:os";
import { join } from "node:path";

const here = import.meta.dirname;
const data = join(here, "data");
const log = join(data, "board.log");

// The arguments.
const usage = (why) => {
  console.error(`server.js: ${why}\nusage: server.js [[ADDR]:PORT ...]`);
  process.exit(2);
};
const listen = [];
for (const a of process.argv.slice(2)) {
  if (a.startsWith("-")) usage(`an unknown option: ${a}`);
  const m = /^(?:(\[[^\]]+\]|[^:\[\]]*):)?(\d+)$/.exec(a);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 65535) usage(`not [ADDR]:PORT: ${a}`);
  const [, addr, p] = m;
  const port = Number(p);
  if (addr === undefined) listen.push({ host: "127.0.0.1", port });
  else if (addr === "") listen.push({ host: "0.0.0.0", port });
  else {
    const host = addr.startsWith("[") ? addr.slice(1, -1) : addr;
    listen.push({ host, port, name: isIP(host) ? undefined : addr });
  }
}
if (listen.length === 0) listen.push({ host: "127.0.0.1", port: 8080 });
// The names given, to answer as Host has them, in lower case as the
// browsers send them.
const names = listen.filter((l) => l.name).map((l) => `${l.name}:${l.port}`.toLowerCase());

// The pages that listen to the board (their responses of /events).
const pages = new Set();
// The server writes the file one post at a time, so that the lines that
// pages get are in the order of the file; a page that joins waits in the
// same line.
let writing = Promise.resolve();

const LINE = /^(clear|stroke|#[0-9a-f]{6} -?\d{1,5} -?\d{1,5} -?\d{1,5} -?\d{1,5})$/;
const FILES = { "/": ["index.html", "text/html"], "/board.js": ["board.js", "text/javascript"] };

// The names of Host that were refused, each told once.
const refused = new Set();

async function handle(req, res) {
  // Only the server's own pages: the Host (against DNS rebinding), the
  // Origin, and a POST of JSON (shima3/shljs#53, M1's review). The Host
  // may be a name of this machine, the address that the connection came
  // to (a browser that opened an address typed it), or a name given.
  const p = req.socket.localPort;
  const a = (req.socket.localAddress ?? "").replace(/^::ffff:/, "");
  const hosts = [`127.0.0.1:${p}`, `localhost:${p}`, `[::1]:${p}`, a.includes(":") ? `[${a}]:${p}` : `${a}:${p}`, ...names];
  const host = req.headers.host?.toLowerCase();
  const origin = req.headers.origin?.toLowerCase();
  if (!hosts.includes(host)) {
    if (host && !refused.has(host) && refused.size < 100) {
      refused.add(host);
      console.error(`the board refused a page that opened it as ${host}: if that is a name of this machine, give ${host} as an argument`);
    }
    return reply(res, 403, "text/plain", "forbidden\n");
  }
  if (origin && !hosts.some((h) => origin === `http://${h}`)) return reply(res, 403, "text/plain", "forbidden\n");
  const { pathname } = new URL(req.url, "http://localhost");
  if (req.method === "GET" && FILES[pathname]) {
    const [file, type] = FILES[pathname];
    return reply(res, 200, `${type}; charset=utf-8`, await readFile(join(here, "web", file)));
  }
  if (req.method === "GET" && pathname === "/events") {
    // The lines so far, then each new line, as an event each.
    // Reading the file and joining pages wait in the same line as writing,
    // so that a stroke posted meanwhile is not lost: it is either in what
    // is read, or sent to this page (M1's review, shima3/shljs#55).
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
    writing = writing.then(async () => {
      for (const line of (await readFile(log, "utf8")).split("\n")) if (line) res.write(`data: ${line}\n\n`);
      pages.add(res);
    });
    await writing;
    req.on("close", () => pages.delete(res));
    if (res.destroyed) pages.delete(res);
    return;
  }
  if (req.method === "POST" && pathname === "/strokes") {
    if (!/^application\/json\s*(;|$)/i.test(req.headers["content-type"] ?? "")) return reply(res, 415, "text/plain", "JSON only\n");
    let lines;
    try {
      let body = "";
      for await (const chunk of req) body += chunk;
      lines = JSON.parse(body);
    } catch {
      return reply(res, 400, "text/plain", "bad JSON\n");
    }
    if (!Array.isArray(lines) || !lines.every((l) => typeof l === "string" && LINE.test(l))) {
      return reply(res, 400, "text/plain", "bad strokes\n");
    }
    writing = writing.then(async () => {
      await appendFile(log, lines.map((l) => `${l}\n`).join(""));
      for (const page of pages) for (const l of lines) page.write(`data: ${l}\n\n`);
    });
    await writing;
    return reply(res, 204);
  }
  reply(res, 404, "text/plain", "not found\n");
}

function reply(res, status, type, body) {
  res.writeHead(status, type ? { "content-type": type, "cache-control": "no-store" } : {});
  res.end(body);
}

const servers = listen.map((l) => createServer(handle).listen(l.port, l.host));
for (const s of servers) {
  s.on("error", (e) => {
    console.error(`server.js: cannot listen: ${e.message}`);
    process.exit(1);
  });
}
await Promise.all(servers.map((s) => new Promise((resolve) => s.once("listening", resolve))));

// A new board each time the server starts, once it listens: a server that
// cannot listen leaves the board of the one that does as it is.
await mkdir(data, { recursive: true });
await writeFile(log, "");

// The URLs to open, from this machine and from others.
const url = (h, port) => `  http://${h.includes(":") ? `[${h}]` : h}:${port}/`;
const loopback = (h) => h === "localhost" || h === "::1" || h.startsWith("127.");
const addresses = Object.values(networkInterfaces()).flat().filter((i) => i.family === "IPv4" && !i.internal).map((i) => i.address);
const mine = [];
const others = [];
for (const l of listen) {
  if (l.host === "0.0.0.0") {
    mine.push(url("127.0.0.1", l.port));
    others.push(...addresses.map((a) => url(a, l.port)));
  } else if (loopback(l.host)) {
    mine.push(url(l.host, l.port));
  } else {
    others.push(url(l.name ?? l.host, l.port));
  }
}
if (mine.length > 0) console.log(["The board, from this machine:", ...mine].join("\n"));
if (others.length > 0) {
  console.log(["The board, from other machines:", ...others].join("\n"));
  console.log("If another machine cannot open it, let node through the firewall of this machine.");
}
console.log("Press Ctrl-C to stop the board.");
