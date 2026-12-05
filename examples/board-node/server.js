// The shared drawing board of examples/board, written in plain JavaScript
// for Node.js, without ShlJS, to compare the two. The board is the same
// file, data/board.log, a stroke ("COLOR X0 Y0 X1 Y1") or "clear" on each
// line. The server adds the strokes that the pages post, and sends every
// line to every page by Server-Sent Events.
//   node examples/board-node/server.js [PORT]
import { createServer } from "node:http";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const here = import.meta.dirname;
const data = join(here, "data");
const log = join(data, "board.log");
const port = Number(process.argv[2] ?? 8080);

// A new board each time the server starts.
await mkdir(data, { recursive: true });
await writeFile(log, "");

// The pages that listen to the board (their responses of /events).
const pages = new Set();
// The server writes the file one post at a time, so that the lines that
// pages get are in the order of the file; a page that joins waits in the
// same line.
let writing = Promise.resolve();

const LINE = /^(clear|#[0-9a-f]{6} -?\d{1,5} -?\d{1,5} -?\d{1,5} -?\d{1,5})$/;
const FILES = { "/": ["index.html", "text/html"], "/board.js": ["board.js", "text/javascript"] };

const server = createServer(async (req, res) => {
  // Only the server's own pages: the Host (against DNS rebinding), the
  // Origin, and a POST of JSON (shima3/shljs#53, M1's review).
  const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
  const origin = req.headers.origin;
  if (!hosts.includes(req.headers.host) || (origin && !hosts.some((h) => origin === `http://${h}`))) {
    return reply(res, 403, "text/plain", "forbidden\n");
  }
  const { pathname } = new URL(req.url, "http://localhost");
  if (req.method === "GET" && FILES[pathname]) {
    const [file, type] = FILES[pathname];
    return reply(res, 200, `${type}; charset=utf-8`, await readFile(join(here, "web", file)));
  }
  if (req.method === "GET" && pathname === "/count") {
    const text = await readFile(log, "utf8");
    return reply(res, 200, "application/json", JSON.stringify({ count: text.split("\n").length - 1 }));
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
});

function reply(res, status, type, body) {
  res.writeHead(status, type ? { "content-type": type, "cache-control": "no-store" } : {});
  res.end(body);
}

server.listen(port, "127.0.0.1");
console.log(`the board: http://127.0.0.1:${port}/`);
