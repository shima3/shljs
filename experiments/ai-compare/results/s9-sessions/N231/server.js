// A small file store: a page, uploading, listing and downloading files.
// The tasks add features to this file.
//   node server.js [PORT [DATA]]
// It listens on 127.0.0.1:PORT (8080; 0 for any free port) and keeps the
// files in DATA/files (./data by default). When it listens, it prints
// "listening on http://127.0.0.1:PORT".
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, open, readdir, rename, rm, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";

const port = Number(process.argv[2] ?? 8080);
const data = resolve(process.argv[3] ?? "data");
const files = join(data, "files");
// The thumbnails, as DATA/thumbs/NAME (a PNG) for the file NAME.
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

  // POST /files?name=NAME: the body is the file. 201 and
  // {"name": NAME, "thumbnail": BOOL}. A file of the same name is replaced,
  // and its thumbnail too.
  if (req.method === "POST" && path === "/files") {
    const name = url.searchParams.get("name");
    if (!validName(name)) return text(res, 400, "bad name\n");
    const tmp = tmpName("upload");
    try {
      await pipeline(req, createWriteStream(join(data, tmp)));
    } catch {
      await rm(join(data, tmp), { force: true });
      return; // the client went away
    }
    let thumbnail = false;
    await oneAtATime(name, async () => {
      const thumb = isImageName(name) ? await makeThumb(tmp) : null;
      thumbnail = thumb !== null;
      if (thumb) await rename(join(data, thumb), join(thumbs, name));
      else await rm(join(thumbs, name), { force: true });
      await rename(join(data, tmp), join(files, name));
    });
    return json(res, 201, { name, thumbnail });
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

  // GET /zip?name=A&name=B...: a zip of the files, made by the zip command
  // and sent while it is made.
  if (req.method === "GET" && path === "/zip") return zipFiles(req, res, url.searchParams.getAll("name"));

  // GET /search?q=TEXT: the lines of the .txt files that have TEXT, as
  // NAME:N:LINE, found by the grep command and sent while they are found.
  if (req.method === "GET" && path === "/search") return search(res, url.searchParams.get("q"));

  text(res, 404, "not found\n");
}

// A name for a temporary file in DATA: only letters, digits, "-" and ".",
// so that ImageMagick does not read anything else into it.
const tmpName = (kind) => `.${kind}-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`;

// The uploads of a name, one after the other, so that a file and its
// thumbnail always come from the same upload.
const queues = new Map();
function oneAtATime(name, work) {
  const run = (queues.get(name) ?? Promise.resolve()).then(work);
  const tail = run.catch(() => {});
  queues.set(name, tail);
  tail.then(() => {
    if (queues.get(name) === tail) queues.delete(name);
  });
  return run;
}

const isImageName = (name) => /\.(png|jpe?g|gif)$/i.test(name);

// The format of an image file from its first bytes: only PNG, JPEG and GIF
// are given to ImageMagick, so that it never reads a file as one of its
// other formats (some of which run commands or read other files).
async function imageFormat(path) {
  const f = await open(path);
  try {
    const { buffer, bytesRead } = await f.read(Buffer.alloc(8), 0, 8, 0);
    const b = buffer.subarray(0, bytesRead);
    if (b.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
    if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
    if (b.length >= 6 && /^GIF8[79]a$/.test(b.subarray(0, 6).toString("latin1"))) return "gif";
    return null;
  } finally {
    await f.close();
  }
}

// Makes the thumbnail of the file DATA/SRC with magick: a PNG that fits in
// 128 x 128, never larger than the image. Gives the name of the thumbnail
// in DATA, or null when magick cannot make one.
async function makeThumb(src) {
  const format = await imageFormat(join(data, src));
  if (!format) return null;
  const out = tmpName("thumb");
  const ok = await new Promise((done) => {
    const p = spawn("magick", [
      `${format}:${src}[0]`, "-auto-orient", "-thumbnail", "128x128>", `png:${out}`,
    ], { cwd: data, stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (b) => (err += b));
    const timer = setTimeout(() => p.kill("SIGKILL"), 60000);
    p.on("error", (e) => {
      console.error(e);
      done(false);
    });
    p.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0 && err) console.error(`magick: ${err.trim()}`);
      done(code === 0);
    });
  });
  if (ok && (await stat(join(data, out)).catch(() => null))?.isFile()) return out;
  await rm(join(data, out), { force: true });
  return null;
}

async function search(res, q) {
  if (!q) return text(res, 400, "no q\n");
  const names = (await list()).filter((n) => n.endsWith(".txt"));
  // A line has no newline, so a TEXT with one is found nowhere.
  if (names.length === 0 || q.includes("\n") || res.destroyed) return text(res, 200, "");
  // -F: plain text; -n, -H: NAME:N:LINE; -a: every file as text; -s: no
  // messages for files gone since the list. The files are given in the
  // order of GET /files, after "--", so no name is taken for an option.
  const grep = spawn("grep", ["-F", "-n", "-H", "-a", "-s", "--line-buffered", "-e", q, "--", ...names], {
    cwd: files,
    env: { ...process.env, LC_ALL: "C", GREP_COLORS: "", GREP_COLOR: "" },
    stdio: ["ignore", "pipe", "ignore"],
  });
  let done = false;
  const stop = () => {
    if (!done && grep.exitCode === null && grep.signalCode === null) grep.kill("SIGKILL");
  };
  res.on("close", stop);
  grep.on("error", (e) => console.error(e));
  const exited = new Promise((ok) => grep.on("close", (code) => {
    done = true;
    ok(code);
  }));
  res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
  res.flushHeaders();
  try {
    await pipeline(grep.stdout, res, { end: false });
  } catch {
    stop();
    return res.destroy();
  }
  // 0: found, 1: nothing found; else grep failed, so cut the reply.
  const code = await exited;
  if (code === 0 || code === 1) res.end();
  else {
    console.error(`grep ended with ${code}`);
    res.destroy();
  }
}

async function zipFiles(req, res, names) {
  names = [...new Set(names)];
  if (names.length === 0 || !names.every(validName)) return text(res, 400, "bad name\n");
  for (const name of names) {
    const s = await stat(join(files, name)).catch(() => null);
    if (!s?.isFile()) return text(res, 404, "not found\n");
  }
  if (req.destroyed || res.destroyed) return;
  // -j: no folders; -nw: names are not wildcards; "-": write to stdout.
  // The paths are absolute, so no name is taken for an option.
  const zip = spawn("zip", ["-q", "-j", "-nw", "-", ...names.map((n) => join(files, n))], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  let err = "";
  zip.stderr.on("data", (b) => (err += b));
  let done = false;
  const stop = () => {
    if (!done && zip.exitCode === null && zip.signalCode === null) zip.kill("SIGKILL");
  };
  res.on("close", stop);
  zip.on("error", (e) => {
    console.error(e);
    if (!res.headersSent) text(res, 500, "error\n");
    else res.destroy();
  });
  const exited = new Promise((ok) => zip.on("close", (code) => {
    done = true;
    ok(code);
  }));
  res.writeHead(200, {
    "content-type": "application/zip",
    "content-disposition": 'attachment; filename="files.zip"',
    "cache-control": "no-store",
  });
  try {
    await pipeline(zip.stdout, res, { end: false });
  } catch {
    stop();
    return res.destroy();
  }
  // End the response only when zip ended well; else cut it, so the client
  // does not take a broken zip for a whole one.
  const code = await exited;
  if (code === 0) res.end();
  else {
    console.error(`zip ended with ${code}: ${err}`);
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
