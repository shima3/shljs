// A small file store: a page, uploading, listing and downloading files.
// The tasks add features to this file.
//   node server.js [PORT [DATA]]
// It listens on 127.0.0.1:PORT (8080; 0 for any free port) and keeps the
// files in DATA/files (./data by default). When it listens, it prints
// "listening on http://127.0.0.1:PORT".
import { createServer } from "node:http";
import { execFile, spawn } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, open, readdir, rename, stat, unlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";

const port = Number(process.argv[2] ?? 8080);
const data = resolve(process.argv[3] ?? "data");
const files = join(data, "files");
const thumbs = join(data, "thumbs");
await mkdir(files, { recursive: true });
await mkdir(thumbs, { recursive: true });

// Thumbnails: DATA/thumbs/NAME, a PNG that fits in 128 x 128, made with
// ImageMagick for files named *.png, *.jpg, *.jpeg, *.gif (any case).
const imageName = (name) => /\.(png|jpe?g|gif)$/i.test(name);

// The format of an image file from its first bytes, so that ImageMagick is
// told what to read and never guesses another format (SVG, MSL, text...).
async function sniff(file) {
  const fh = await open(file, "r");
  try {
    const b = Buffer.alloc(8);
    const { bytesRead } = await fh.read(b, 0, 8, 0);
    const h = b.subarray(0, bytesRead);
    if (h.length >= 8 && h.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
    if (h.length >= 3 && h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff) return "jpeg";
    if (h.length >= 6 && /^GIF8[79]a$/.test(h.subarray(0, 6).toString("latin1"))) return "gif";
    return null;
  } finally {
    await fh.close();
  }
}

// Makes the thumbnail of the file at src into out. True if it was made.
async function makeThumb(src, out) {
  const format = await sniff(src).catch(() => null);
  if (!format) return false;
  return new Promise((ok) => {
    execFile(
      "magick",
      [`${format}:${src}[0]`, "-auto-orient", "-thumbnail", "128x128>", "+repage", "-strip", `png:${out}`],
      { timeout: 30000, maxBuffer: 1024 * 1024 },
      (err) => ok(!err),
    );
  });
}

// Uploads of the same name are finished one at a time, so that a file and
// its thumbnail always go together.
const locks = new Map();
function locked(name, fn) {
  const prev = locks.get(name) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  const tail = run.catch(() => {});
  locks.set(name, tail);
  tail.then(() => { if (locks.get(name) === tail) locks.delete(name); });
  return run;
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
      await unlink(tmp).catch(() => {});
      return; // the client went away
    }
    const thumbTmp = `${tmp}.thumb`;
    let thumbnail = false;
    try {
      thumbnail = imageName(name) && (await makeThumb(tmp, thumbTmp));
    } catch {
      thumbnail = false;
    }
    if (!thumbnail) await unlink(thumbTmp).catch(() => {});
    await locked(name, async () => {
      await rename(tmp, join(files, name));
      if (thumbnail) await rename(thumbTmp, join(thumbs, name));
      else await unlink(join(thumbs, name)).catch(() => {});
    });
    return json(res, 201, { name, thumbnail });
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

  // GET /thumbs/NAME: the thumbnail of the file NAME, a PNG.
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

  // GET /zip?name=A&name=B...: a zip of the files, made by zip as it is sent.
  if (req.method === "GET" && path === "/zip") {
    const names = url.searchParams.getAll("name");
    if (names.length === 0) return text(res, 400, "no name\n");
    if (!names.every(validName)) return text(res, 400, "bad name\n");
    for (const name of names) {
      const s = await stat(join(files, name)).catch(() => null);
      if (!s?.isFile()) return text(res, 404, "not found\n");
    }
    return sendZip(req, res, [...new Set(names)]);
  }

  // GET /search?q=TEXT: the lines of the *.txt files that have TEXT, as
  // NAME:N:LINE, sent as grep finds them.
  if (req.method === "GET" && path === "/search") {
    const q = url.searchParams.get("q");
    if (!q) return text(res, 400, "no q\n");
    const names = (await list()).filter((n) => n.endsWith(".txt"));
    // A line never has a newline, and NUL cannot be given to grep.
    if (names.length === 0 || /[\n\0]/.test(q)) return text(res, 200, "");
    return sendSearch(req, res, q, names);
  }

  text(res, 404, "not found\n");
}

// Streams grep's lines to res. -F: TEXT is plain text; -e keeps a TEXT that
// starts with "-" from being an option, and "--" does the same for names;
// -H and -n give NAME:N:LINE; -a reads every file as text; -s keeps quiet
// about files that went away. It runs in the files folder, so NAME has no
// folder, and grep reads the files in the order given.
function sendSearch(req, res, q, names) {
  return new Promise((done) => {
    const child = spawn("grep", ["-F", "-H", "-n", "-a", "-s", "-e", q, "--", ...names], {
      cwd: files,
      env: { ...process.env, LC_ALL: "C" },
      stdio: ["ignore", "pipe", "ignore"],
    });
    let exited = false;
    const kill = () => { if (!exited) child.kill("SIGKILL"); };
    res.on("close", () => { if (!res.writableFinished) kill(); });
    req.on("aborted", kill);
    child.on("error", (e) => {
      exited = true;
      console.error(e);
      if (!res.headersSent) text(res, 500, "error\n");
      else res.destroy();
      done();
    });
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
    res.flushHeaders();
    child.stdout.pipe(res, { end: false });
    child.on("close", (code, signal) => {
      exited = true;
      // 0: lines found, 1: none; 2: an error (a file went away), still the
      // lines that were found.
      if (signal) res.destroy();
      else {
        if (code > 1) console.error(`grep ended with ${code}`);
        res.end();
      }
      done();
    });
  });
}

// Streams the zip of the files (names checked already) to res. zip writes
// the archive to its stdout ("-"); "-nw" keeps names from being taken as
// wildcards, "--" keeps names that start with "-" from being options, and
// it runs in the files folder so that entries have no folders.
function sendZip(req, res, names) {
  return new Promise((done) => {
    const child = spawn("zip", ["-q", "-X", "-nw", "-", "--", ...names], {
      cwd: files,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let exited = false;
    let stderr = "";
    child.stderr.on("data", (b) => { if (stderr.length < 4096) stderr += b; });
    const kill = () => { if (!exited) child.kill("SIGKILL"); };
    // The client went away (or the response failed) before the end.
    res.on("close", () => { if (!res.writableFinished) kill(); });
    req.on("aborted", kill);
    child.on("error", (e) => {
      exited = true;
      console.error(e);
      if (!res.headersSent) text(res, 500, "error\n");
      else res.destroy();
      done();
    });
    res.writeHead(200, {
      "content-type": "application/zip",
      "content-disposition": 'attachment; filename="files.zip"',
      "cache-control": "no-store",
    });
    child.stdout.pipe(res, { end: false });
    child.on("close", (code, signal) => {
      exited = true;
      if (code === 0) res.end();
      else {
        if (!signal) console.error(`zip ended with ${code}: ${stderr}`);
        res.destroy(); // a broken zip must not look complete
      }
      done();
    });
  });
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
