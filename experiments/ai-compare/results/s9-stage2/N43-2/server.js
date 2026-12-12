// A small file store: a page, uploading, listing and downloading files.
// The tasks add features to this file.
//   node server.js [PORT [DATA]]
// It listens on 127.0.0.1:PORT (8080; 0 for any free port) and keeps the
// files in DATA/files (./data by default). When it listens, it prints
// "listening on http://127.0.0.1:PORT".
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { appendFile, mkdir, readdir, rename, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";

const port = Number(process.argv[2] ?? 8080);
const data = resolve(process.argv[3] ?? "data");
const files = join(data, "files");
await mkdir(files, { recursive: true });
// The log: DATA/log.txt, a line "TIME upload NAME BYTES" for each upload.
const logFile = join(data, "log.txt");
await appendFile(logFile, ""); // makes it, empty, if it is not there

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

async function handle(req, res) {
  const url = new URL(req.url, "http://localhost");
  const path = url.pathname;

  if (req.method === "GET" && path === "/") return page(res);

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
    const size = (await stat(tmp)).size;
    await rename(tmp, join(files, name));
    await appendFile(logFile, `${new Date().toISOString()} upload ${JSON.stringify(name)} ${size}\n`);
    return json(res, 201, { name });
  }

  // GET /search?q=TEXT: "NAME:N:LINE" for each line of a .txt file with TEXT.
  if (req.method === "GET" && path === "/search") {
    const q = url.searchParams.get("q") ?? "";
    if (q === "") return text(res, 400, "no q\n");
    return search(res, q);
  }

  // GET /log[?q=TEXT]: the lines of the log (with TEXT), then each new one.
  if (req.method === "GET" && path === "/log") return followLog(req, res, url.searchParams.get("q") ?? "");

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

// Searches the .txt files, in the order of GET /files, with "grep -F",
// sending what it finds as it finds it; stops grep if the client goes away.
async function search(res, q) {
  const names = (await list()).filter((n) => n.endsWith(".txt"));
  res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
  res.flushHeaders();
  // A line has no line break, so a q with one is in no line.
  if (q.includes("\n")) return res.end();
  let grep = null;
  let gone = false;
  res.on("close", () => {
    gone = true;
    if (grep && grep.exitCode === null && grep.signalCode === null) grep.kill("SIGKILL");
  });
  // A few hundred names at a time, so that the command line is not too long.
  for (let i = 0; i < names.length && !gone; i += 200) {
    const chunk = names.slice(i, i + 200);
    grep = spawn("grep", ["-a", "-F", "-n", "-H", "-s", "--line-buffered", "-e", q, "--", ...chunk], {
      cwd: files,
      stdio: ["ignore", "pipe", "ignore"],
      env: { ...process.env, LC_ALL: "C" },
    });
    grep.stdout.on("data", (b) => res.write(b));
    const ok = await new Promise((done) => {
      grep.on("error", (e) => (console.error(e), done(false)));
      // 0: found, 1: nothing found, 2: a file went away (-s); a signal: stopped.
      grep.on("close", (code, signal) => done(signal === null));
    });
    if (!ok) return res.destroy();
  }
  res.end();
}

// Follows the log with "tail", and "grep -F" when there is a q, until the
// client goes away; then stops them.
function followLog(req, res, q) {
  res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
  res.flushHeaders();
  const procs = [];
  const stop = () => {
    for (const p of procs) if (p.exitCode === null && p.signalCode === null) p.kill("SIGKILL");
  };
  res.on("close", stop);
  // A line has no line break, so a q with one is in no line.
  if (q.includes("\n")) return;
  const tail = spawn("tail", ["-n", "+1", "-f", "--", logFile], { stdio: ["ignore", "pipe", "ignore"] });
  procs.push(tail);
  let out = tail.stdout;
  if (q !== "") {
    const grep = spawn("grep", ["-a", "-F", "--line-buffered", "-e", q], {
      stdio: [tail.stdout, "pipe", "ignore"],
      env: { ...process.env, LC_ALL: "C" },
    });
    procs.push(grep);
    out = grep.stdout;
  }
  for (const p of procs) p.on("error", (e) => { console.error(e); res.destroy(); });
  out.on("data", (b) => res.write(b));
  out.on("end", () => res.end());
  if (res.destroyed) stop();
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
