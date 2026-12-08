// A small file store: a page, uploading, listing and downloading files.
// The tasks add features to this file.
//   node server.js [PORT [DATA]]
// It listens on 127.0.0.1:PORT (8080; 0 for any free port) and keeps the
// files in DATA/files (./data by default). When it listens, it prints
// "listening on http://127.0.0.1:PORT".
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, open, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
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

async function list() {
  const names = [];
  for (const e of await readdir(files, { withFileTypes: true })) if (e.isFile()) names.push(e.name);
  return names.sort();
}

// Thumbnails live in DATA/thumbs, named by a hash of the file name, so that
// no file name reaches the file system or a command line of ImageMagick.
const thumbPath = (name) => join(thumbs, createHash("sha256").update(name).digest("hex") + ".png");
const isImageName = (name) => /\.(png|jpe?g|gif)$/i.test(name);

// The ImageMagick coder for the content, from its first bytes; only PNG,
// JPEG and GIF are read, so no other coder (SVG, MVG, text, ...) is used.
function coderOf(head) {
  if (head.length >= 8 && head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "jpeg";
  if (head.length >= 6 && /^GIF8[79]a$/.test(head.subarray(0, 6).toString("latin1"))) return "gif";
  return null;
}

// Makes the thumbnail of the file as a PNG: gives the bytes, or null when
// ImageMagick cannot read it. The file goes to magick on its stdin and the
// PNG comes back on its stdout.
async function makeThumb(file) {
  const fh = await open(file, "r");
  try {
    const head = Buffer.alloc(8);
    const { bytesRead } = await fh.read(head, 0, 8, 0);
    const coder = coderOf(head.subarray(0, bytesRead));
    if (!coder) return null;
    return await new Promise((ok) => {
      const child = spawn("magick", [
        "-limit", "memory", "256MiB", "-limit", "map", "512MiB", "-limit", "disk", "1GiB",
        "-limit", "time", "30",
        `${coder}:-[0]`, "-auto-orient", "-thumbnail", "128x128>", "-strip", "png:-",
      ], { stdio: [fh.fd, "pipe", "ignore"] });
      const out = [];
      const timer = setTimeout(() => child.kill("SIGKILL"), 30000);
      child.stdout.on("data", (b) => out.push(b));
      child.on("error", () => { clearTimeout(timer); ok(null); });
      child.on("close", (code) => {
        clearTimeout(timer);
        const buf = Buffer.concat(out);
        ok(code === 0 && coderOf(buf) === "png" ? buf : null);
      });
    });
  } finally {
    await fh.close();
  }
}

// One upload of a name at a time puts its file and its thumbnail in place.
const locks = new Map();
async function locked(name, fn) {
  const prev = locks.get(name) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  const tail = run.catch(() => {});
  locks.set(name, tail);
  try {
    return await run;
  } finally {
    if (locks.get(name) === tail) locks.delete(name);
  }
}

// Searches one file with grep for the lines that have the text, and writes
// them to res as "NAME:N:LINE". The text goes to grep on its stdin (-F -f -),
// so neither it nor a name can be taken as an option. Gives false when the
// client went away, after grep has been killed.
function grepFile(res, name, text) {
  return new Promise((ok) => {
    const child = spawn("grep", ["-n", "-F", "-a", "-s", "-f", "-", "--", join(files, name)], {
      stdio: ["pipe", "pipe", "ignore"],
      env: { PATH: process.env.PATH, LC_ALL: "C" },
    });
    child.stdin.on("error", () => {});
    child.stdin.end(text + "\n");
    const prefix = Buffer.from(name + ":");
    let atStart = true;
    let gone = false;
    const onClose = () => {
      if (res.writableFinished) return;
      gone = true;
      child.kill("SIGKILL");
    };
    res.on("close", onClose);
    child.stdout.on("data", (chunk) => {
      // Put the name before each line of grep's output.
      const parts = [];
      let from = 0;
      for (;;) {
        if (atStart && from < chunk.length) parts.push(prefix);
        const nl = chunk.indexOf(10, from);
        if (nl === -1) {
          parts.push(chunk.subarray(from));
          atStart = from >= chunk.length ? atStart : false;
          break;
        }
        parts.push(chunk.subarray(from, nl + 1));
        atStart = true;
        from = nl + 1;
        if (from >= chunk.length) break;
      }
      if (!res.write(Buffer.concat(parts))) {
        child.stdout.pause();
        res.once("drain", () => child.stdout.resume());
      }
    });
    const done = () => {
      res.off("close", onClose);
      ok(!gone);
    };
    child.on("error", done);
    child.on("close", done);
  });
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
    const thumbnail = await locked(name, async () => {
      const thumb = isImageName(name) ? await makeThumb(tmp).catch(() => null) : null;
      const tp = thumbPath(name);
      if (thumb) {
        const ttmp = `${tmp}.thumb`;
        await writeFile(ttmp, thumb);
        await rename(ttmp, tp);
      } else {
        await rm(tp, { force: true });
      }
      await rename(tmp, join(files, name));
      return thumb !== null;
    }).catch(async (e) => {
      await rm(tmp, { force: true });
      throw e;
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

  // GET /search?q=TEXT: the lines of the .txt files that have TEXT, as
  // "NAME:N:LINE", sent while they are found.
  if (req.method === "GET" && path === "/search") {
    const q = url.searchParams.get("q");
    if (!q) return text(res, 400, "missing q\n");
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
    // A line never has a newline, so a text with one is found nowhere.
    if (q.includes("\n")) return res.end();
    for (const name of (await list()).filter((n) => n.endsWith(".txt"))) {
      if (res.destroyed || !(await grepFile(res, name, q))) return;
    }
    return res.end();
  }

  // GET /zip?name=A&name=B...: a zip of the files, made by zip while it is
  // sent. zip runs in the folder of the files, so each entry is at the top
  // under its name; the names come after "--" and -nw turns off zip's
  // wildcards, so no name is taken as an option or a pattern.
  if (req.method === "GET" && path === "/zip") {
    const names = url.searchParams.getAll("name");
    if (names.length === 0) return text(res, 400, "no name\n");
    if (!names.every(validName)) return text(res, 400, "bad name\n");
    for (const name of names) {
      const s = await stat(join(files, name)).catch(() => null);
      if (!s?.isFile()) return text(res, 404, "not found\n");
    }
    const child = spawn("zip", ["-q", "-nw", "-", "--", ...new Set(names)], {
      cwd: files,
      stdio: ["ignore", "pipe", "ignore"],
    });
    const kill = () => {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    };
    res.on("close", kill);
    res.writeHead(200, {
      "content-type": "application/zip",
      "content-disposition": 'attachment; filename="files.zip"',
      "cache-control": "no-store",
    });
    const exited = new Promise((ok) => {
      child.on("error", () => ok(-1));
      child.on("close", (code) => ok(code));
    });
    try {
      await pipeline(child.stdout, res, { end: false });
    } catch {
      kill();
      return res.destroy();
    }
    // A zip that did not end well (a file gone meanwhile) is cut off, so
    // the client does not take it for a whole one.
    if ((await exited) !== 0) return res.destroy();
    return res.end();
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
    const file = thumbPath(name);
    const s = await stat(file).catch(() => null);
    if (!s?.isFile()) return text(res, 404, "not found\n");
    res.writeHead(200, { "content-type": "image/png", "content-length": s.size, "cache-control": "no-store" });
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
