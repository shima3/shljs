// A small file store: a page, uploading, listing and downloading files.
// The tasks add features to this file.
//   node server.js [PORT [DATA]]
// It listens on 127.0.0.1:PORT (8080; 0 for any free port) and keeps the
// files in DATA/files (./data by default). When it listens, it prints
// "listening on http://127.0.0.1:PORT".
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { appendFile, mkdir, readdir, rename, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";

const port = Number(process.argv[2] ?? 8080);
const data = resolve(process.argv[3] ?? "data");
const files = join(data, "files");
await mkdir(files, { recursive: true });
// The log: DATA/log.txt, made empty if it is not there.
const log = join(data, "log.txt");
await writeFile(log, "", { flag: "a" });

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
    await rename(tmp, join(files, name));
    const { size } = await stat(join(files, name));
    // One write with O_APPEND, so that lines of uploads at once do not mix.
    await appendFile(log, `${new Date().toISOString()} upload ${JSON.stringify(name)} ${size}\n`);
    return json(res, 201, { name });
  }

  // GET /search?q=TEXT: "NAME:N:LINE" for each line of the .txt files that
  // has TEXT (case counts), in the order of GET /files, sent as found.
  if (req.method === "GET" && path === "/search") {
    const q = url.searchParams.get("q") ?? "";
    if (q === "") return text(res, 400, "no q\n");
    return search(res, q, (await list()).filter((n) => n.endsWith(".txt")));
  }

  // GET /log[?q=TEXT]: the lines of the log, then each new one, until the
  // client goes away; with q, only the lines that have TEXT (case counts).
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

function search(res, q, names) {
  res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
  // No files: nothing to search (grep with no files would read its input).
  // A line never has a line break, so a q with one has no lines; grep would
  // take it as two patterns.
  if (names.length === 0 || q.includes("\n")) return res.end();
  res.flushHeaders();
  // grep goes through the files in the order given; -H puts the name, -n
  // the number of the line, -a gives the lines of a file that looks binary.
  const grep = spawn("grep", ["--line-buffered", "-H", "-n", "-a", "-F", "-e", q, "--", ...names], {
    cwd: files,
    stdio: ["ignore", "pipe", "ignore"],
  });
  res.on("close", () => {
    if (grep.exitCode === null && grep.signalCode === null) grep.kill("SIGKILL");
  });
  grep.on("error", () => res.destroy());
  grep.stdout.on("data", (b) => res.write(b));
  grep.stdout.on("end", () => res.end());
}

function followLog(req, res, q) {
  res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
  res.flushHeaders();
  const procs = [];
  const stop = () => {
    for (const p of procs) if (p.exitCode === null && p.signalCode === null) p.kill("SIGKILL");
  };
  res.on("close", stop);
  // A log line never has a line break, so a q with one has no lines; grep
  // would take it as two patterns.
  if (q.includes("\n")) return;
  const tail = spawn("tail", ["-n", "+1", "-f", "--", log], { stdio: ["ignore", "pipe", "ignore"] });
  procs.push(tail);
  let out = tail.stdout;
  if (q !== "") {
    const grep = spawn("grep", ["--line-buffered", "-F", "-e", q], { stdio: ["pipe", "pipe", "ignore"] });
    procs.push(grep);
    tail.stdout.pipe(grep.stdin);
    grep.stdin.on("error", () => {});
    out = grep.stdout;
  }
  for (const p of procs) p.on("error", () => res.destroy());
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
