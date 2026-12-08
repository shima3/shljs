// A small file store: a page, uploading, listing and downloading files.
// The tasks add features to this file.
//   node server.js [PORT [DATA]]
// It listens on 127.0.0.1:PORT (8080; 0 for any free port) and keeps the
// files in DATA/files (./data by default). When it listens, it prints
// "listening on http://127.0.0.1:PORT".
import { createServer } from "node:http";
import { execFile, spawn } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, open, readdir, rename, rm, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";

const port = Number(process.argv[2] ?? 8080);
const data = resolve(process.argv[3] ?? "data");
const files = join(data, "files");
const thumbs = join(data, "thumbs");
await mkdir(files, { recursive: true });
await mkdir(thumbs, { recursive: true });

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

// Thumbnails: DATA/thumbs/NAME is the PNG thumbnail of DATA/files/NAME.
const imageName = /\.(png|jpe?g|gif)$/i;

// The ImageMagick coder for the first bytes of a file, or null when they
// are not those of a PNG, JPEG or GIF. Naming the coder keeps ImageMagick
// from reading the file as any other format it knows.
async function coderOf(file) {
  const fh = await open(file, "r");
  try {
    const { buffer, bytesRead } = await fh.read(Buffer.alloc(8), 0, 8, 0);
    const b = buffer.subarray(0, bytesRead);
    if (b.length >= 8 && b.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
    if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
    if (b.length >= 6 && /^GIF8[79]a$/.test(b.subarray(0, 6).toString("latin1"))) return "gif";
    return null;
  } finally {
    await fh.close();
  }
}

// Makes the thumbnail of src (a path the app chose) in out. True when made.
async function makeThumb(src, out) {
  const coder = await coderOf(src);
  if (!coder) return false;
  const ok = await new Promise((done) => {
    execFile("magick", [
      "-limit", "memory", "256MiB", "-limit", "disk", "1GiB",
      "-limit", "width", "20000", "-limit", "height", "20000",
      `${coder}:${src}[0]`, "-auto-orient", "-thumbnail", "128x128>", "-strip", `png:${out}`,
    ], { timeout: 60000, maxBuffer: 1 << 20 }, (err) => done(!err));
  });
  if (!ok) await rm(out, { force: true });
  return ok;
}

// Runs fn after the earlier calls for the same name have ended, so that a
// file and its thumbnail are replaced together.
const locks = new Map();
function locked(name, fn) {
  const run = (locks.get(name) ?? Promise.resolve()).then(fn);
  const tail = run.catch(() => {});
  locks.set(name, tail);
  tail.then(() => { if (locks.get(name) === tail) locks.delete(name); });
  return run;
}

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

async function zip(res, names) {
  if (names.length === 0 || !names.every(validName)) return text(res, 400, "bad name\n");
  names = [...new Set(names)];
  for (const n of names) {
    const s = await stat(join(files, n)).catch(() => null);
    if (!s?.isFile()) return text(res, 404, "not found\n");
  }
  // "./NAME" and -nw: a name is never taken as an option or a wildcard.
  // -D: no folder entries; -X: no extra attributes; "-": to stdout.
  const proc = spawn("zip", ["-q", "-D", "-X", "-nw", "-", "--", ...names.map((n) => `./${n}`)], {
    cwd: files,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let err = "";
  proc.stderr.on("data", (b) => (err += b).length > 10000 && (err = err.slice(-10000)));
  const ended = new Promise((ok) => proc.on("close", (code, signal) => ok({ code, signal })));
  const failed = new Promise((ok) => proc.on("error", ok));
  const stop = () => {
    if (proc.exitCode === null && proc.signalCode === null) proc.kill("SIGKILL");
  };
  res.on("close", stop);
  res.writeHead(200, {
    "content-type": "application/zip",
    "content-disposition": 'attachment; filename="files.zip"',
    "cache-control": "no-store",
  });
  try {
    await pipeline(proc.stdout, res, { end: false });
  } catch {
    stop();
    res.destroy();
    return;
  }
  const r = await Promise.race([ended, failed.then((e) => ({ error: e }))]);
  if (r.code === 0) return res.end();
  // zip failed: cut the connection so the client sees the zip is not whole.
  console.error("zip failed:", r.error ?? r.code ?? r.signal, err);
  res.destroy();
}

// Prefixes each line of the grep output with "NAME:".
function prefixLines(name) {
  const prefix = Buffer.from(`${name}:`);
  let atStart = true;
  return new Transform({
    transform(chunk, _enc, done) {
      const parts = [];
      let from = 0;
      while (from < chunk.length) {
        if (atStart) parts.push(prefix);
        const nl = chunk.indexOf(10, from);
        const to = nl === -1 ? chunk.length : nl + 1;
        parts.push(chunk.subarray(from, to));
        atStart = nl !== -1;
        from = to;
      }
      done(null, Buffer.concat(parts));
    },
  });
}

async function search(req, res, q) {
  if (!q) return text(res, 400, "no q\n");
  res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
  // A line cannot hold a newline, and an argument cannot hold a NUL.
  if (/[\n\0]/.test(q)) return res.end();
  let proc = null;
  let gone = false;
  const stop = () => {
    gone = true;
    if (proc && proc.exitCode === null && proc.signalCode === null) proc.kill("SIGKILL");
  };
  res.on("close", () => { if (!res.writableFinished) stop(); });
  for (const name of (await list()).filter((n) => n.endsWith(".txt"))) {
    if (gone) return;
    // One grep for each file, so that the name comes from the app, not from
    // the output. -F: plain text; -a: every file as text; LC_ALL=C: bytes.
    proc = spawn("grep", ["-F", "-n", "-a", "-e", q, "--", `./${name}`], {
      cwd: files,
      stdio: ["ignore", "pipe", "ignore"],
      env: { ...process.env, LC_ALL: "C" },
    });
    const ended = new Promise((ok) => {
      proc.on("close", ok);
      proc.on("error", ok);
    });
    try {
      await pipeline(proc.stdout, prefixLines(name), res, { end: false });
    } catch {
      stop();
      res.destroy();
      return;
    }
    await ended; // 1: no line found; 2: the file went away. Both: go on.
  }
  if (!gone) res.end();
}

async function handle(req, res) {
  const url = new URL(req.url, "http://localhost");
  const path = url.pathname;

  if (req.method === "GET" && path === "/") return page(res);

  // GET /files: the names of the files, as a JSON array, sorted.
  if (req.method === "GET" && path === "/files") return json(res, 200, await list());

  // POST /files?name=NAME: the body is the file. 201 and
  // {"name": NAME, "thumbnail": MADE}. A file of the same name is replaced,
  // and its thumbnail with it.
  if (req.method === "POST" && path === "/files") {
    const name = url.searchParams.get("name");
    if (!validName(name)) return text(res, 400, "bad name\n");
    const tmp = join(data, `.upload-${process.pid}-${Date.now()}-${Math.random()}`);
    try {
      await pipeline(req, createWriteStream(tmp));
    } catch {
      return; // the client went away
    }
    const thumbTmp = `${tmp}.thumb.png`;
    try {
      const thumbnail = imageName.test(name) && (await makeThumb(tmp, thumbTmp));
      await locked(name, async () => {
        await rename(tmp, join(files, name));
        if (thumbnail) await rename(thumbTmp, join(thumbs, name));
        else await rm(join(thumbs, name), { force: true });
      });
      return json(res, 201, { name, thumbnail });
    } finally {
      await rm(tmp, { force: true });
      await rm(thumbTmp, { force: true });
    }
  }

  // GET /zip?name=A&name=B...: a zip of the files, made by "zip" and sent
  // as it is made. 400 for no name or a refused one, 404 for a missing file.
  if (req.method === "GET" && path === "/zip") return zip(res, url.searchParams.getAll("name"));

  // GET /search?q=TEXT: "NAME:N:LINE" for each line of the .txt files that
  // has TEXT, found by "grep" and sent as found. 400 for no or empty q.
  if (req.method === "GET" && path === "/search") return search(req, res, url.searchParams.get("q"));

  // GET /thumbs/NAME: the PNG thumbnail of the file NAME, or 404.
  if (req.method === "GET" && path.startsWith("/thumbs/")) {
    let name;
    try {
      name = decodeURIComponent(path.slice("/thumbs/".length));
    } catch {
      return text(res, 400, "bad name\n");
    }
    if (!validName(name)) return text(res, 400, "bad name\n");
    const file = join(thumbs, name);
    const s = await stat(file).catch(() => null);
    if (!s?.isFile()) return text(res, 404, "not found\n");
    res.writeHead(200, { "content-type": "image/png", "content-length": s.size, "cache-control": "no-store" });
    return pipeline(createReadStream(file), res).catch(() => {});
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
