// A small file store: a page, uploading, listing and downloading files.
// The tasks add features to this file.
//   node server.js [PORT [DATA]]
// It listens on 127.0.0.1:PORT (8080; 0 for any free port) and keeps the
// files in DATA/files (./data by default). When it listens, it prints
// "listening on http://127.0.0.1:PORT".
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { appendFileSync, createReadStream, createWriteStream, writeFileSync } from "node:fs";
import { mkdir, readdir, rename, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";

const port = Number(process.argv[2] ?? 8080);
const data = resolve(process.argv[3] ?? "data");
const files = join(data, "files");
await mkdir(files, { recursive: true });
const logFile = join(data, "log.txt");
try {
  writeFileSync(logFile, "", { flag: "wx" }); // make it, empty, if it is not there
} catch (e) {
  if (e.code !== "EEXIST") throw e;
}

// Adds a line to the log, at once, so that "tail -f" sees it.
function log(line) {
  appendFileSync(logFile, line + "\n");
}

// GET /log[?q=TEXT]: the lines of the log, then the new ones, from "tail",
// filtered by "grep -F" when q is given. It goes on until the client goes
// away; then the processes are stopped.
function followLog(req, res, q) {
  res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
  res.flushHeaders();
  // A line of the log has no line break and no NUL, so such a TEXT matches
  // nothing: keep the response open, but send no line.
  if (q.includes("\n") || q.includes("\0")) {
    req.socket.on("close", () => res.end());
    return;
  }
  const procs = [];
  const tail = spawn("tail", ["-n", "+1", "-F", "-s", "0.2", "--", logFile], {
    stdio: ["ignore", "pipe", "ignore"],
  });
  procs.push(tail);
  let out = tail.stdout;
  if (q !== "") {
    const grep = spawn("grep", ["--line-buffered", "-F", "-e", q], { stdio: ["pipe", "pipe", "ignore"] });
    procs.push(grep);
    tail.stdout.pipe(grep.stdin);
    grep.stdin.on("error", () => {});
    out = grep.stdout;
  }
  let done = false;
  const stop = () => {
    if (done) return;
    done = true;
    for (const p of procs) {
      if (p.exitCode === null && p.signalCode === null) p.kill("SIGKILL");
    }
    res.end();
  };
  for (const p of procs) p.on("error", stop);
  out.on("data", (b) => res.write(b));
  out.on("end", stop);
  res.on("close", stop);
  req.socket.on("close", stop);
}

// A file name: not empty, no "/", "\" or NUL, not "." or "..", and at most
// 200 bytes. Blanks, a leading "-" and other characters are allowed.
function validName(name) {
  return typeof name === "string" && name !== "" && name !== "." && name !== ".." &&
    !/[\/\\\0]/.test(name) && Buffer.byteLength(name) <= 200;
}

function reply(res, status, type, body) {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
  res.end(body);
}
const text = (res, status, body) => reply(res, status, "text/plain; charset=utf-8", body);
const json = (res, status, value) => reply(res, status, "application/json", JSON.stringify(value));

async function list() {
  const names = [];
  for (const e of await readdir(files, { withFileTypes: true })) if (e.isFile()) names.push(e.name);
  return names.sort();
}

const escape = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function page(res) {
  const items = (await list())
    .map((n) => `<li><a href="/files/${encodeURIComponent(n)}">${escape(n)}</a></li>`)
    .join("\n");
  reply(res, 200, "text/html; charset=utf-8", `<!doctype html>
<meta charset="utf-8">
<title>Files</title>
<h1>Files</h1>
<input type="file" id="file"> <button id="up">Upload</button>
<ul>
${items}
</ul>
<script>
document.getElementById("up").onclick = async () => {
  const f = document.getElementById("file").files[0];
  if (!f) return;
  await fetch("/files?name=" + encodeURIComponent(f.name), { method: "POST", body: f });
  location.reload();
};
</script>
`);
}

// GET /search?q=TEXT: the lines of the .txt files that have TEXT, as
// "NAME:N:LINE", from "grep -F -n", run on one file after the other in the
// order of GET /files. Each line is sent as soon as grep gives it. When the
// client goes away, the grep that runs is stopped and no other is started.
async function search(req, res, q) {
  res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
  res.flushHeaders();
  // A line has no line break, and an argument cannot hold a NUL: such a TEXT
  // finds nothing.
  if (q.includes("\n") || q.includes("\0")) return res.end();
  let gone = false;
  let current = null;
  const goAway = () => {
    if (res.writableEnded) return;
    gone = true;
    if (current && current.exitCode === null && current.signalCode === null) current.kill("SIGKILL");
  };
  res.on("close", goAway);
  req.socket.on("close", goAway);
  const names = (await list()).filter((n) => n.endsWith(".txt"));
  for (const name of names) {
    if (gone) return;
    const prefix = Buffer.from(name + ":");
    await new Promise((done) => {
      const grep = spawn("grep", ["--line-buffered", "-a", "-n", "-F", "-e", q, "--", join(files, name)], {
        stdio: ["ignore", "pipe", "ignore"],
      });
      current = grep;
      let rest = Buffer.alloc(0);
      grep.stdout.on("data", (b) => {
        let buf = Buffer.concat([rest, b]);
        let i;
        const out = [];
        while ((i = buf.indexOf(10)) >= 0) {
          out.push(prefix, buf.subarray(0, i + 1));
          buf = buf.subarray(i + 1);
        }
        rest = buf;
        if (out.length && !gone) res.write(Buffer.concat(out));
      });
      grep.on("error", done);
      grep.on("close", () => {
        if (rest.length && !gone) res.write(Buffer.concat([prefix, rest, Buffer.from("\n")]));
        done();
      });
    });
    current = null;
  }
  if (!gone) res.end();
}

async function handle(req, res) {
  const url = new URL(req.url, "http://localhost");
  const path = url.pathname;

  if (req.method === "GET" && path === "/") return page(res);

  if (req.method === "GET" && path === "/search") {
    const q = url.searchParams.get("q") ?? "";
    if (q === "") return text(res, 400, "no q\n");
    return search(req, res, q);
  }

  if (req.method === "GET" && path === "/log") return followLog(req, res, url.searchParams.get("q") ?? "");

  // GET /files: the names of the files, as a JSON array, sorted.
  if (req.method === "GET" && path === "/files") return json(res, 200, await list());

  // POST /files?name=NAME: the body is the file. 201 and {"name": NAME}.
  // A file of the same name is replaced.
  if (req.method === "POST" && path === "/files") {
    const name = url.searchParams.get("name");
    if (!validName(name)) return text(res, 400, "bad name\n");
    const tmp = join(data, `.upload-${process.pid}-${Date.now()}-${Math.random()}`);
    try {
      await pipeline(req, createWriteStream(tmp));
    } catch {
      return; // the client went away
    }
    await rename(tmp, join(files, name));
    const { size } = await stat(join(files, name));
    log(`${new Date().toISOString()} upload ${JSON.stringify(name)} ${size}`);
    return json(res, 201, { name });
  }

  // GET /files/NAME: the file.
  if (req.method === "GET" && path.startsWith("/files/")) {
    const name = decodeURIComponent(path.slice("/files/".length));
    if (!validName(name)) return text(res, 400, "bad name\n");
    const file = join(files, name);
    const s = await stat(file).catch(() => null);
    if (!s?.isFile()) return text(res, 404, "not found\n");
    res.writeHead(200, { "content-type": "application/octet-stream", "content-length": s.size });
    return pipeline(createReadStream(file), res).catch(() => {});
  }

  text(res, 404, "not found\n");
}

const server = createServer((req, res) => {
  handle(req, res).catch((e) => {
    console.error(e);
    if (!res.headersSent) text(res, 500, "error\n");
    else res.destroy();
  });
});
server.listen(port, "127.0.0.1", () => {
  console.log(`listening on http://127.0.0.1:${server.address().port}`);
});
