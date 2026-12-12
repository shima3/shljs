// A small file store: a page, uploading, listing and downloading files.
// The tasks add features to this file.
//   node server.js [PORT [DATA]]
// It listens on 127.0.0.1:PORT (8080; 0 for any free port) and keeps the
// files in DATA/files (./data by default). When it listens, it prints
// "listening on http://127.0.0.1:PORT".
import { createServer } from "node:http";
import { execFile, spawn } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readdir, rename, stat, unlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";

const port = Number(process.argv[2] ?? 8080);
const data = resolve(process.argv[3] ?? "data");
const files = join(data, "files");
// The thumbnails are in DATA/thumbs, under the names of their files.
const thumbs = join(data, "thumbs");
await mkdir(files, { recursive: true });
await mkdir(thumbs, { recursive: true });

// The ImageMagick format of a file that gets a thumbnail, by its name, or
// null. The format is given to magick, so that it reads the file only as
// that format, whatever is in it.
function imageFormat(name) {
  const m = /\.(png|jpe?g|gif)$/i.exec(name);
  if (!m) return null;
  const ext = m[1].toLowerCase();
  return ext === "png" ? "png" : ext === "gif" ? "gif" : "jpeg";
}

// Makes the thumbnail of the image src at dest: a PNG that fits in
// 128 x 128, the ratio kept, not enlarged. True when it was made.
function makeThumb(src, format, dest) {
  return new Promise((ok) => {
    execFile("magick", [
      `${format}:${src}[0]`, "-auto-orient", "-thumbnail", "128x128>", "-strip", `png:${dest}`,
    ], { timeout: 60000, killSignal: "SIGKILL" }, (e) => ok(!e));
  });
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

  // POST /files?name=NAME: the body is the file. 201 and {"name": NAME,
  // "thumbnail": true or false}.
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
    // The thumbnail is made from the upload before it takes the place of
    // the file, and then takes the place of the old thumbnail (or that is
    // removed).
    const format = imageFormat(name);
    let thumbnail = false;
    if (format) {
      thumbnail = await makeThumb(tmp, format, `${tmp}.png`);
      if (!thumbnail) await unlink(`${tmp}.png`).catch(() => {});
    }
    await rename(tmp, join(files, name));
    if (thumbnail) await rename(`${tmp}.png`, join(thumbs, name));
    else await unlink(join(thumbs, name)).catch(() => {});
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

  // GET /zip?name=A&name=B...: a zip of the files, made by "zip" and sent
  // while it is made.
  if (req.method === "GET" && path === "/zip") return zip(req, res, url.searchParams.getAll("name"));

  if (req.method === "GET" && path === "/search") return search(req, res, url.searchParams.get("q"));

  text(res, 404, "not found\n");
}

async function zip(req, res, names) {
  if (names.length === 0 || !names.every(validName)) return text(res, 400, "bad name\n");
  names = [...new Set(names)];
  for (const name of names) {
    const s = await stat(join(files, name)).catch(() => null);
    if (!s?.isFile()) return text(res, 404, "not found\n");
  }
  // -nw: no wildcards; "--": the names are not options, even with a "-".
  return stream(req, res, "zip", ["-q", "-X", "-nw", "-", "--", ...names], {
    "content-type": "application/zip",
    "content-disposition": 'attachment; filename="files.zip"',
  }, (code) => code === 0);
}

// Runs the command in DATA/files and sends what it writes as the body,
// while it writes it. When the client goes away, the command is killed. If
// the command ends badly (ok(code) is false), the connection is cut, so the
// client cannot take the body as whole.
async function stream(req, res, command, args, headers, ok) {
  const proc = spawn(command, args, {
    cwd: files,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, LC_ALL: "C" },
  });
  let err = "";
  proc.stderr.on("data", (b) => (err += b));
  let done = false;
  const exited = new Promise((resolve) => {
    proc.on("exit", (code, signal) => { done = true; resolve({ code, signal }); });
    proc.on("error", (e) => { done = true; resolve({ error: e }); });
  });
  const stop = () => { if (!done) proc.kill("SIGKILL"); };
  res.on("close", stop);
  req.on("close", () => { if (!res.writableFinished) stop(); });

  res.writeHead(200, { ...headers, "cache-control": "no-store" });
  res.flushHeaders();
  try {
    await pipeline(proc.stdout, res, { end: false });
  } catch {
    stop();
    res.destroy();
    return;
  }
  const r = await exited;
  if (!r.error && ok(r.code)) return res.end();
  if (!res.destroyed) console.error(`${command} failed:`, r.error ?? r.code ?? r.signal, err);
  res.destroy();
}

// GET /search?q=TEXT: the lines of the .txt files that have TEXT, as
// "NAME:N:LINE", the files in the order of GET /files.
async function search(req, res, q) {
  if (!q) return text(res, 400, "no q\n");
  const names = (await list()).filter((n) => n.endsWith(".txt"));
  // A line cannot have a newline in it; and grep with no files would read stdin.
  if (names.length === 0 || /[\n\r]/.test(q)) return text(res, 200, "");
  // -F: plain text; -a: binary files too; --line-buffered: each line sent
  // when found; -s: no messages for a file gone
  // since the listing; "--": names with a "-" are not options.
  return stream(req, res, "grep", ["-F", "-a", "-n", "-H", "-s", "--line-buffered", "-e", q, "--", ...names], {
    "content-type": "text/plain; charset=utf-8",
  }, (code) => code === 0 || code === 1 || code === 2);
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
