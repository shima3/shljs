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
import { pipeline } from "node:stream/promises";

const port = Number(process.argv[2] ?? 8080);
const data = resolve(process.argv[3] ?? "data");
const files = join(data, "files");
const thumbs = join(data, "thumbs");
await mkdir(files, { recursive: true });
await mkdir(thumbs, { recursive: true });

// Thumbnails: DATA/thumbs/NAME is a PNG that fits in 128 x 128, of the
// image DATA/files/NAME. Only names ending in .png, .jpg, .jpeg or .gif get one.
const imageName = (name) => /\.(png|jpe?g|gif)$/i.test(name);

// Makes the thumbnail of the file src in out; true if ImageMagick made it.
// The image goes to magick on its stdin ("-[0]": its first frame), and the
// output is a path of the app's own, so that no file name is read as an
// option, a format prefix or a frame selection.
async function makeThumb(src, out) {
  const fh = await open(src, "r");
  try {
    return await new Promise((ok) => {
      const p = execFile("magick", ["-[0]", "-auto-orient", "-thumbnail", "128x128>", `png:${out}`],
        { timeout: 30000 }, (err) => ok(!err));
      p.stdin.on("error", () => {});
      pipeline(fh.createReadStream(), p.stdin).catch(() => {});
    });
  } finally {
    await fh.close().catch(() => {});
  }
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
      return; // the client went away
    }
    let thumbnail = false;
    const tmpThumb = `${tmp}.thumb.png`;
    if (imageName(name)) {
      thumbnail = await makeThumb(tmp, tmpThumb);
      if (thumbnail) thumbnail = !!(await stat(tmpThumb).catch(() => null))?.isFile();
    }
    await rename(tmp, join(files, name));
    if (thumbnail) await rename(tmpThumb, join(thumbs, name));
    else {
      await rm(tmpThumb, { force: true });
      await rm(join(thumbs, name), { force: true });
    }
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
    const name = decodeURIComponent(path.slice("/thumbs/".length));
    if (!validName(name)) return text(res, 400, "bad name\n");
    const file = join(thumbs, name);
    const s = await stat(file).catch(() => null);
    if (!s?.isFile()) return text(res, 404, "not found\n");
    res.writeHead(200, { "content-type": "image/png", "content-length": s.size, "cache-control": "no-store" });
    return pipeline(createReadStream(file), res).catch(() => {});
  }

  // GET /zip?name=A&name=B...: a zip of the files, made by the zip command
  // and sent while it is made. Each name is given as "./NAME" (so that no
  // name is read as an option) with -nw (so that no name is a wildcard);
  // zip stores it as NAME. When the client goes away, zip is killed.
  if (req.method === "GET" && path === "/zip") {
    const names = url.searchParams.getAll("name");
    if (names.length === 0 || !names.every(validName)) return text(res, 400, "bad name\n");
    for (const name of names) {
      const s = await stat(join(files, name)).catch(() => null);
      if (!s?.isFile()) return text(res, 404, "not found\n");
    }
    const unique = [...new Set(names)];
    const p = spawn("zip", ["-q", "-X", "-nw", "-", ...unique.map((n) => `./${n}`)],
      { cwd: files, stdio: ["ignore", "pipe", "pipe"] });
    let err = "";
    p.stderr.on("data", (b) => (err += b));
    const exited = new Promise((ok) => {
      p.on("close", (code, signal) => ok({ code, signal }));
      p.on("error", (e) => ok({ code: -1, error: e }));
    });
    const kill = () => {
      if (p.exitCode === null && p.signalCode === null) p.kill("SIGKILL");
    };
    res.on("close", () => {
      if (!res.writableFinished) kill();
    });
    res.writeHead(200, {
      "content-type": "application/zip",
      "content-disposition": 'attachment; filename="files.zip"',
      "cache-control": "no-store",
    });
    try {
      await pipeline(p.stdout, res, { end: false });
    } catch {
      kill();
      return;
    }
    const r = await exited;
    if (r.code === 0) res.end();
    else {
      if (err) console.error(err.trim());
      res.destroy(); // a zip that was cut short: the client sees an error
    }
    return;
  }

  // GET /search?q=TEXT: the lines of the .txt files that have TEXT (plain
  // text, case counts), as NAME:N:LINE, sent while grep finds them. grep is
  // run on one file at a time, in the order of GET /files, as "./NAME" after
  // "--" (so that no name is an option or stdin), with -F and -e (so that
  // TEXT is neither a pattern nor an option). When the client goes away,
  // grep is killed and no other file is searched.
  if (req.method === "GET" && path === "/search") {
    const q = url.searchParams.get("q");
    if (!q) return text(res, 400, "no q\n");
    const names = (await list()).filter((n) => n.endsWith(".txt"));
    let gone = false;
    let p = null;
    const kill = () => {
      if (p && p.exitCode === null && p.signalCode === null) p.kill("SIGKILL");
    };
    res.on("close", () => {
      if (!res.writableFinished) {
        gone = true;
        kill();
      }
    });
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
    for (const name of names) {
      if (gone) return;
      p = spawn("grep", ["-n", "-a", "-F", "-e", q, "--", `./${name}`],
        { cwd: files, stdio: ["ignore", "pipe", "pipe"] });
      let err = "";
      p.stderr.on("data", (b) => (err += b));
      const exited = new Promise((ok) => {
        p.on("close", (code, signal) => ok({ code, signal }));
        p.on("error", (e) => ok({ code: -1, error: e }));
      });
      const prefix = Buffer.from(`${name}:`);
      let rest = Buffer.alloc(0);
      for await (const chunk of p.stdout) {
        if (gone) break;
        let buf = Buffer.concat([rest, chunk]);
        const out = [];
        let i;
        while ((i = buf.indexOf(10)) !== -1) {
          out.push(prefix, buf.subarray(0, i + 1));
          buf = buf.subarray(i + 1);
        }
        rest = buf;
        if (out.length && !res.write(Buffer.concat(out))) {
          await new Promise((ok) => {
            res.once("drain", ok);
            res.once("close", ok);
          });
        }
      }
      const r = await exited;
      if (gone) return;
      if (rest.length) res.write(Buffer.concat([prefix, rest, Buffer.from("\n")]));
      if (r.code !== 0 && r.code !== 1) {
        if (err) console.error(err.trim());
        res.destroy(); // grep failed: the client sees an error
        return;
      }
    }
    res.end();
    return;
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
