// A small file store: a page, uploading, listing and downloading files.
// The tasks add features to this file.
//   node server.js [PORT [DATA]]
// It listens on 127.0.0.1:PORT (8080; 0 for any free port) and keeps the
// files in DATA/files (./data by default). When it listens, it prints
// "listening on http://127.0.0.1:PORT".
import { createServer } from "node:http";
import { execFile, spawn } from "node:child_process";
import { createReadStream, createWriteStream, openSync, readSync, closeSync } from "node:fs";
import { mkdir, readdir, rename, rm, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";

const port = Number(process.argv[2] ?? 8080);
const data = resolve(process.argv[3] ?? "data");
const files = join(data, "files");
await mkdir(files, { recursive: true });
// The thumbnails, as PNGs, under the names of their files. They are kept
// apart from the files, so the store does not list them.
const thumbs = join(data, "thumbs");
await mkdir(thumbs, { recursive: true });

// A file name: not empty, no "/", "\" or NUL, not "." or "..", and at most
// 200 bytes. Blanks, a leading "-" and other characters are allowed.
function validName(name) {
  return typeof name === "string" && name !== "" && name !== "." && name !== ".." &&
    !/[\/\\\0]/.test(name) && Buffer.byteLength(name) <= 200;
}

// The ImageMagick coder for the content of the file, from its first bytes:
// only PNG, JPEG and GIF are read, so ImageMagick is never asked to read
// other formats (SVG, MVG, ...) whatever the content of an upload is.
function imageCoder(path) {
  const buf = Buffer.alloc(8);
  let n = 0;
  const fd = openSync(path, "r");
  try {
    n = readSync(fd, buf, 0, 8, 0);
  } finally {
    closeSync(fd);
  }
  const head = buf.subarray(0, n);
  if (head.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (n >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "jpeg";
  if (/^GIF8[79]a$/.test(head.subarray(0, 6).toString("latin1"))) return "gif";
  return null;
}

// Makes the thumbnail of the file at src, for a file of the name, at out: a
// PNG that fits in 128 x 128, not enlarged. Gives whether it made one.
async function makeThumb(name, src, out) {
  if (!/\.(png|jpe?g|gif)$/i.test(name)) return false;
  const coder = imageCoder(src);
  if (!coder) return false;
  const ok = await new Promise((done) => {
    execFile(
      "magick",
      [`${coder}:${src}[0]`, "-auto-orient", "-thumbnail", "128x128>", `png:${out}`],
      { timeout: 60000 },
      (err) => done(!err),
    );
  });
  const s = ok && (await stat(out).catch(() => null));
  if (s?.isFile() && s.size > 0) return true;
  await rm(out, { force: true });
  return false;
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
    const thumbTmp = `${tmp}.thumb`;
    const thumbnail = await makeThumb(name, tmp, thumbTmp);
    await rename(tmp, join(files, name));
    if (thumbnail) await rename(thumbTmp, join(thumbs, name));
    else await rm(join(thumbs, name), { force: true });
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

  // GET /thumbs/NAME: the thumbnail of the file, a PNG.
  if (req.method === "GET" && path.startsWith("/thumbs/")) {
    const name = decodeURIComponent(path.slice("/thumbs/".length));
    if (!validName(name)) return text(res, 400, "bad name\n");
    const file = join(thumbs, name);
    const s = await stat(file).catch(() => null);
    if (!s?.isFile()) return text(res, 404, "not found\n");
    res.writeHead(200, { "content-type": "image/png", "content-length": s.size, "cache-control": "no-store" });
    return pipeline(createReadStream(file), res).catch(() => {});
  }

  // GET /search?q=TEXT: the lines of the .txt files that have TEXT, as
  // NAME:N:LINE, sent while they are found.
  if (req.method === "GET" && path === "/search") return search(req, res, url.searchParams.get("q"));

  // GET /zip?name=A&name=B...: a zip of the files, made by "zip" and sent
  // while it is made.
  if (req.method === "GET" && path === "/zip") return zip(res, url.searchParams.getAll("name"));

  text(res, 404, "not found\n");
}

async function search(req, res, q) {
  if (!q) return text(res, 400, "no q\n");
  const names = (await list()).filter((n) => n.endsWith(".txt"));
  res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
  // grep -F reads a newline in the text as two texts; no line has a
  // newline (or a NUL, which no argument can hold), so nothing is found.
  if (/[\n\0]/.test(q)) return res.end();
  let proc = null;
  let gone = false;
  res.on("close", () => {
    if (res.writableFinished) return;
    gone = true;
    if (proc && proc.exitCode === null && proc.signalCode === null) proc.kill("SIGKILL");
  });
  const prefix = (name) => Buffer.from(`${name}:`);
  for (const name of names) {
    if (gone) return;
    // One grep for each file, in the order of the store: -F the text is
    // not a pattern, -n line numbers, -a a file is read as text. "./" keeps a
    // name from being read as an option; the name is put back in front of
    // each line here.
    proc = spawn("grep", ["-F", "-n", "-a", "-e", q, "--", `./${name}`], {
      cwd: files,
      stdio: ["ignore", "pipe", "ignore"],
      env: { ...process.env, LC_ALL: "C" },
    });
    proc.on("error", () => {});
    const head = prefix(name);
    let rest = Buffer.alloc(0);
    const out = proc.stdout;
    out.on("data", (b) => {
      if (gone || res.destroyed) return;
      const buf = rest.length ? Buffer.concat([rest, b]) : b;
      const parts = [];
      let start = 0;
      for (let i = buf.indexOf(10); i !== -1; i = buf.indexOf(10, start)) {
        parts.push(head, buf.subarray(start, i + 1));
        start = i + 1;
      }
      rest = Buffer.from(buf.subarray(start));
      if (parts.length && !res.write(Buffer.concat(parts))) {
        out.pause();
        res.once("drain", () => out.resume());
      }
    });
    await new Promise((ok) => proc.on("close", ok));
    if (rest.length && !gone && !res.destroyed) res.write(Buffer.concat([head, rest, Buffer.from("\n")]));
  }
  proc = null;
  if (!gone) res.end();
}

async function zip(res, names) {
  if (names.length === 0) return text(res, 400, "no name\n");
  if (!names.every(validName)) return text(res, 400, "bad name\n");
  names = [...new Set(names)];
  for (const name of names) {
    const s = await stat(join(files, name)).catch(() => null);
    if (!s?.isFile()) return text(res, 404, "not found\n");
  }
  if (res.destroyed) return;
  // "./" keeps a name from being read as an option or as "-" (stdin); -nw
  // keeps zip from treating "*", "?" and "[" as wildcards. The entries are
  // stored without the "./".
  const proc = spawn("zip", ["-q", "-nw", "-", "--", ...names.map((n) => `./${n}`)], {
    cwd: files,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let err = "";
  proc.stderr.on("data", (b) => (err += b));
  const done = new Promise((ok) => proc.on("close", (code, signal) => ok({ code, signal })));
  proc.on("error", () => {}); // e.g. zip is missing: close follows
  const stop = () => {
    if (proc.exitCode === null && proc.signalCode === null) proc.kill("SIGKILL");
  };
  res.on("close", () => {
    if (!res.writableFinished) stop();
  });
  res.writeHead(200, {
    "content-type": "application/zip",
    "content-disposition": 'attachment; filename="files.zip"',
    "cache-control": "no-store",
  });
  proc.stdout.on("data", (b) => {
    if (res.destroyed) return;
    if (!res.write(b)) {
      proc.stdout.pause();
      res.once("drain", () => proc.stdout.resume());
    }
  });
  const { code, signal } = await done;
  if (code === 0) res.end();
  else {
    if (!res.destroyed) console.error(`zip failed: ${code ?? signal} ${err}`);
    res.destroy();
  }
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
