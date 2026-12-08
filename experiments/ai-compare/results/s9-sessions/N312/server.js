// A small file store: a page, uploading, listing and downloading files.
// The tasks add features to this file.
//   node server.js [PORT [DATA]]
// It listens on 127.0.0.1:PORT (8080; 0 for any free port) and keeps the
// files in DATA/files (./data by default). When it listens, it prints
// "listening on http://127.0.0.1:PORT".
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readdir, rename, stat, unlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";

const port = Number(process.argv[2] ?? 8080);
const data = resolve(process.argv[3] ?? "data");
const files = join(data, "files");
const thumbs = join(data, "thumbs"); // DATA/thumbs/NAME: the PNG thumbnail of DATA/files/NAME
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
  // {"name": NAME, "thumbnail": MADE}. A file of the same name is replaced,
  // and its thumbnail too (or removed, when the new file gets none).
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
    const thumb = await makeThumbnail(name, tmp);
    if (thumb) await rename(thumb, join(thumbs, name));
    else await unlink(join(thumbs, name)).catch(() => {});
    await rename(tmp, join(files, name));
    return json(res, 201, { name, thumbnail: thumb !== null });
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

  // GET /thumbs/NAME: the thumbnail of the file NAME, or 404.
  if (req.method === "GET" && path.startsWith("/thumbs/")) {
    const name = decodeURIComponent(path.slice("/thumbs/".length));
    if (!validName(name)) return text(res, 400, "bad name\n");
    const file = join(thumbs, name);
    const s = await stat(file).catch(() => null);
    if (!s?.isFile()) return text(res, 404, "not found\n");
    res.writeHead(200, { "content-type": "image/png", "content-length": s.size, "cache-control": "no-store" });
    return pipeline(createReadStream(file), res).catch(() => {});
  }

  // GET /zip?name=A&name=B...: a zip of the files named.
  if (req.method === "GET" && path === "/zip") return zipFiles(res, url.searchParams.getAll("name"));

  // GET /search?q=TEXT: the lines of the .txt files that have TEXT.
  if (req.method === "GET" && path === "/search") return search(req, res, url.searchParams.get("q"));

  text(res, 404, "not found\n");
}

// Sends a zip of the files, made by zip as it is sent. All names are checked
// before anything is sent: 400 for none or a refused one, 404 for a missing
// file. When the client goes away, zip is killed.
async function zipFiles(res, names) {
  names = [...new Set(names)];
  if (names.length === 0) return text(res, 400, "no name\n");
  if (!names.every(validName)) return text(res, 400, "bad name\n");
  for (const name of names) {
    const s = await stat(join(files, name)).catch(() => null);
    if (!s?.isFile()) return text(res, 404, "not found\n");
  }
  res.writeHead(200, {
    "content-type": "application/zip",
    "content-disposition": 'attachment; filename="files.zip"',
    "cache-control": "no-store",
  });
  // -nw: names are not patterns; -X: no extra attributes; "-": to stdout;
  // "--": the names that follow are not options.
  const child = spawn("zip", ["-q", "-nw", "-X", "-", "--", ...names], {
    cwd: files,
    stdio: ["ignore", "pipe", "ignore"],
  });
  const exited = new Promise((ok) => child.on("close", (code) => ok(code)));
  child.on("error", () => {});
  res.on("close", () => {
    if (!res.writableFinished) child.kill("SIGKILL");
  });
  try {
    await pipeline(child.stdout, res, { end: false });
  } catch {
    child.kill("SIGKILL");
    return; // the client went away
  }
  // A zip that failed (a file removed meanwhile...) must not look complete.
  if ((await exited) === 0) res.end();
  else res.destroy();
}

// The ImageMagick reader for each kind of image name. Naming it keeps magick
// from reading the file as any other format it knows (SVG, MVG, text...).
const imageCoders = { png: "png", jpg: "jpeg", jpeg: "jpeg", gif: "gif" };

// Makes the thumbnail of the uploaded file src (to be named name): a PNG
// that fits in 128 x 128, never enlarged, of the first frame. Gives the path
// of the new thumbnail (a temporary file in DATA), or null when the name is
// not of an image or magick cannot read the file.
async function makeThumbnail(name, src) {
  const coder = imageCoders[/\.([^.]*)$/.exec(name)?.[1].toLowerCase()];
  if (!coder) return null;
  const out = `${src}.thumb.png`;
  const ok = await new Promise((done) => {
    const p = spawn("magick", [`${coder}:${src}[0]`, "-auto-orient", "-thumbnail", "128x128>", `png:${out}`], {
      stdio: "ignore",
      timeout: 60000,
      killSignal: "SIGKILL",
    });
    p.on("error", () => done(false));
    p.on("close", (code) => done(code === 0));
  });
  if (ok && (await stat(out).catch(() => null))?.isFile()) return out;
  await unlink(out).catch(() => {});
  return null;
}

// Runs grep on each .txt file in turn (in the order of GET /files), so the
// lines come out in order, and sends its output as it comes. When the client
// goes away, the grep that runs is killed and no other is started.
async function search(req, res, q) {
  if (!q) return text(res, 400, "no q\n");
  const names = (await list()).filter((n) => n.endsWith(".txt"));
  res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
  // A line cannot have a newline, and grep would take it as two patterns.
  if (q.includes("\n")) return res.end();
  let gone = false;
  let child = null;
  res.on("close", () => {
    if (res.writableFinished) return;
    gone = true;
    child?.kill("SIGKILL");
  });
  for (const name of names) {
    if (gone) return;
    child = spawn("grep", ["-a", "-H", "-n", "-F", "-e", q, "--", name], {
      cwd: files,
      stdio: ["ignore", "pipe", "ignore"],
      env: { ...process.env, LC_ALL: "C" },
    });
    const done = new Promise((ok) => child.on("close", ok));
    child.stdout.on("data", (b) => {
      if (!gone && !res.write(b)) {
        child.stdout.pause();
        res.once("drain", () => child.stdout.resume());
      }
    });
    await done;
    child = null;
  }
  if (!gone) res.end();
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
