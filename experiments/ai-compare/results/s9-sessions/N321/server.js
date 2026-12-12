// A small file store: a page, uploading, listing and downloading files.
// The tasks add features to this file.
//   node server.js [PORT [DATA]]
// It listens on 127.0.0.1:PORT (8080; 0 for any free port) and keeps the
// files in DATA/files (./data by default). When it listens, it prints
// "listening on http://127.0.0.1:PORT".
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { createReadStream, createWriteStream, openSync, closeSync } from "node:fs";
import { mkdir, readdir, rename, rm, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";

const port = Number(process.argv[2] ?? 8080);
const data = resolve(process.argv[3] ?? "data");
const files = join(data, "files");
// The thumbnails are in DATA/thumbs, under the name of their file, so that
// they are not files of the store.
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
    const thumbnail = await makeThumb(name);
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

  // GET /thumbs/NAME: the thumbnail of the file NAME.
  if (req.method === "GET" && path.startsWith("/thumbs/")) {
    const name = decodeURIComponent(path.slice("/thumbs/".length));
    if (!validName(name)) return text(res, 400, "bad name\n");
    const file = join(thumbs, name);
    const s = await stat(file).catch(() => null);
    if (!s?.isFile()) return text(res, 404, "not found\n");
    res.writeHead(200, { "content-type": "image/png", "content-length": s.size, "cache-control": "no-store" });
    return pipeline(createReadStream(file), res).catch(() => {});
  }

  // GET /zip?name=A&name=B...: a zip of the files, made by zip as it is sent.
  if (req.method === "GET" && path === "/zip") return zipFiles(res, url.searchParams.getAll("name"));

  // GET /search?q=TEXT: the lines of the .txt files that have TEXT.
  if (req.method === "GET" && path === "/search") return search(res, url.searchParams.get("q"));

  text(res, 404, "not found\n");
}

// Makes the thumbnail of the file NAME, or removes the old one when the
// file gets none. Gives whether one was made.
async function makeThumb(name) {
  const thumb = join(thumbs, name);
  if (/\.(png|jpe?g|gif)$/i.test(name)) {
    const tmp = join(data, `.thumb-${process.pid}-${Date.now()}-${Math.random()}`);
    // The image comes on stdin ("-[0]": its first frame), so that the name
    // of the file is never read by magick as an option, a format or a
    // pattern; magick finds the format from the bytes.
    let fd;
    try {
      fd = openSync(join(files, name), "r");
    } catch {
      return false;
    }
    const ok = await new Promise((done) => {
      const child = spawn("magick", ["-[0]", "-auto-orient", "-thumbnail", "128x128>", `png:${tmp}`], {
        stdio: [fd, "ignore", "ignore"],
      });
      const timer = setTimeout(() => child.kill("SIGKILL"), 30000);
      child.on("error", () => done(false));
      child.on("close", (code) => {
        clearTimeout(timer);
        done(code === 0);
      });
    });
    closeSync(fd);
    if (ok && (await stat(tmp).catch(() => null))?.size > 0) {
      await rename(tmp, thumb);
      return true;
    }
    await rm(tmp, { force: true });
  }
  await rm(thumb, { force: true });
  return false;
}

async function zipFiles(res, names) {
  if (names.length === 0 || !names.every(validName)) return text(res, 400, "bad name\n");
  for (const name of names) {
    const st = await stat(join(files, name)).catch(() => null);
    if (!st?.isFile()) return text(res, 404, "not found\n");
  }
  // "-": the zip to stdout; -nw: names are not wildcards; "--": names that
  // start with "-" are not options. It runs in the folder of the files, so
  // each entry is at the top under its own name.
  const child = spawn("zip", ["-q", "-nw", "-", "--", ...new Set(names)], {
    cwd: files,
    stdio: ["ignore", "pipe", "ignore"],
  });
  res.on("close", () => {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
  });
  res.writeHead(200, {
    "content-type": "application/zip",
    "content-disposition": 'attachment; filename="files.zip"',
    "cache-control": "no-store",
  });
  child.on("error", () => res.destroy());
  child.on("close", (code) => {
    if (code !== 0) res.destroy(); // a broken zip must not look complete
  });
  return pipeline(child.stdout, res).catch(() => child.kill("SIGKILL"));
}

// Each file is searched by its own grep, one after the other, so the lines
// come in the order of the files; each line found is sent at once.
async function search(res, q) {
  if (!q) return text(res, 400, "no q\n");
  const names = (await list()).filter((n) => n.endsWith(".txt"));
  res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
  res.flushHeaders();
  let child = null;
  let gone = false;
  res.on("close", () => {
    gone = true;
    child?.kill("SIGKILL");
  });
  for (const name of names) {
    if (gone) return;
    await new Promise((done) => {
      // -F: plain text; -a: binary files as text; -s: no message for a file gone.
      child = spawn("grep", ["-F", "-n", "-a", "-s", "-e", q, "--", name], {
        cwd: files,
        stdio: ["ignore", "pipe", "ignore"],
      });
      const prefix = Buffer.from(name + ":");
      let rest = Buffer.alloc(0);
      child.stdout.on("data", (b) => {
        if (gone) return;
        let buf = Buffer.concat([rest, b]);
        let out = [];
        let i;
        while ((i = buf.indexOf(10)) !== -1) {
          out.push(prefix, buf.subarray(0, i + 1));
          buf = buf.subarray(i + 1);
        }
        rest = buf;
        if (out.length > 0) res.write(Buffer.concat(out));
      });
      child.on("error", () => done());
      child.on("close", () => {
        if (!gone && rest.length > 0) res.write(Buffer.concat([prefix, rest, Buffer.from("\n")]));
        child = null;
        done();
      });
    });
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
