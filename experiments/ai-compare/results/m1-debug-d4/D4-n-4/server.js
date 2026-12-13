// A small file store: a page, uploading, listing and downloading files.
// The tasks add features to this file.
// Tasks 1-4 in Node.js.
//   node server.js [PORT [DATA]]
// It listens on 127.0.0.1:PORT (8080; 0 for any free port) and keeps the
// files in DATA/files (./data by default). When it listens, it prints
// "listening on http://127.0.0.1:PORT".
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { accessSync, constants, createReadStream, createWriteStream, statSync, watch } from "node:fs";
import { open } from "node:fs/promises";
import { appendFile, mkdir, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { delimiter, join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";

const port = Number(process.argv[2] ?? 8080);
const data = resolve(process.argv[3] ?? "data");
const files = join(data, "files");
const thumbs = join(data, "thumbs");
await mkdir(files, { recursive: true });
await mkdir(thumbs, { recursive: true });
// Task 4: the log, made if it is not there.
const log = join(data, "log.txt");
await writeFile(log, "", { flag: "a" });

// Task 1: makes the thumbnail of a file, or removes it; true if made.
async function thumbnail(name) {
  const thumb = join(thumbs, `${name}.png`);
  await rm(thumb, { force: true });
  if (!/\.(png|jpe?g|gif)$/i.test(name)) return false;
  const tmp = join(thumbs, `.tmp-${process.pid}-${Date.now()}-${Math.random()}.png`);
  // The image comes from the standard input ("-"), so that no character of
  // the name (a leading "-", "%", ":") means anything to magick; "[0]" for
  // the first frame of a GIF.
  const input = await open(join(files, name));
  const ok = await new Promise((done) => {
    const child = spawn("magick", ["-[0]", "-thumbnail", "128x128>", `png:${tmp}`], {
      stdio: [input.fd, "ignore", "ignore"],
    });
    // A failure (magick not on the PATH, or a file it cannot read) is
    // written; the upload still succeeds.
    child.on("error", (e) => {
      console.error(`thumbnail of ${JSON.stringify(name)}: ${e.message}`);
      done(false);
    });
    // After "error", "close" comes too, with a code below 0.
    child.on("close", (code, signal) => {
      if (code > 0 || signal) console.error(`thumbnail of ${JSON.stringify(name)}: magick: ${signal ?? `status ${code}`}`);
      done(code === 0);
    });
  }).finally(() => input.close());
  if (!ok) {
    await rm(tmp, { force: true });
    return false;
  }
  await rename(tmp, thumb);
  return true;
}

// Tasks 2 and 3: runs a command and sends its output; stops it when the
// client goes away.
function send(res, cmd, args, headers, okStatus = [0]) {
  const child = spawn(cmd, args, { cwd: files, stdio: ["ignore", "pipe", "pipe"] });
  res.writeHead(200, headers);
  child.stdout.pipe(res, { end: false });
  child.stderr.resume();
  // The command cannot start (not on the PATH): the reply is cut.
  child.on("error", () => res.destroy());
  res.on("close", () => {
    if (child.exitCode === null) child.kill();
  });
  child.on("close", (code) => {
    if (okStatus.includes(code)) res.end();
    else res.destroy();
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

// Task 4: whether a command is on the PATH.
function onPath(cmd) {
  for (const d of (process.env.PATH ?? "").split(delimiter)) {
    if (!d) continue;
    try {
      accessSync(join(d, cmd), constants.X_OK);
      if (statSync(join(d, cmd)).isFile()) return true;
    } catch {}
  }
  return false;
}

// Task 4: as "tail -n +1 -f": gives the bytes of a file, then each new byte
// as it is added, until stopped. Returns the function that stops it.
function followFile(file, onData, onError) {
  let pos = 0;
  let stopped = false;
  let busy = false;
  let again = false;
  let fh = null;
  const buf = Buffer.alloc(64 * 1024);
  async function read() {
    if (stopped) return;
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    try {
      if (!fh) {
        const h = await open(file, "r");
        if (stopped) {
          await h.close();
          return;
        }
        fh = h;
      }
      for (;;) {
        const { size } = await fh.stat();
        if (size < pos) pos = 0; // the log was cut: from the start again
        if (size === pos || stopped) break;
        const { bytesRead } = await fh.read(buf, 0, Math.min(buf.length, size - pos), pos);
        if (bytesRead === 0) break;
        pos += bytesRead;
        if (!stopped) onData(Buffer.from(buf.subarray(0, bytesRead)));
      }
    } catch (e) {
      if (!stopped) {
        stop();
        onError(e);
      }
      return;
    } finally {
      busy = false;
    }
    if (again) {
      again = false;
      read();
    }
  }
  let watcher = null;
  try {
    watcher = watch(file, () => read());
    watcher.on("error", () => {});
  } catch {}
  // fs.watch may miss a change: a check now and then as well.
  const timer = setInterval(read, 200);
  function stop() {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    watcher?.close();
    fh?.close().catch(() => {});
    fh = null;
  }
  read();
  return stop;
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
    const made = await thumbnail(name);
    const { size } = await stat(join(files, name));
    await appendFile(log, `${new Date().toISOString()} upload ${JSON.stringify(name)} ${size}\n`);
    return json(res, 201, { name, thumbnail: made });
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

  // Task 1: GET /thumbs/NAME.
  if (req.method === "GET" && path.startsWith("/thumbs/")) {
    const name = decodeURIComponent(path.slice("/thumbs/".length));
    if (!validName(name)) return text(res, 400, "bad name\n");
    const file = join(thumbs, `${name}.png`);
    const s = await stat(file).catch(() => null);
    if (!s?.isFile()) return text(res, 404, "not found\n");
    res.writeHead(200, { "content-type": "image/png", "content-length": s.size });
    return pipeline(createReadStream(file), res).catch(() => {});
  }

  // Task 2: GET /zip?name=A&name=B.
  if (req.method === "GET" && path === "/zip") {
    const names = url.searchParams.getAll("name");
    if (names.length === 0 || !names.every(validName)) return text(res, 400, "bad name\n");
    for (const n of names) {
      if (!(await stat(join(files, n)).catch(() => null))?.isFile()) return text(res, 404, "not found\n");
    }
    // -nw: no wildcards; "./" against a leading "-".
    return send(res, "zip", ["-q", "-nw", "-", ...names.map((n) => `./${n}`)], {
      "content-type": "application/zip",
      "content-disposition": 'attachment; filename="files.zip"',
    });
  }

  // Task 3: GET /search?q=TEXT, or ?re=PATTERN (a POSIX BRE).
  if (req.method === "GET" && path === "/search") {
    const q = url.searchParams.get("q");
    const re = url.searchParams.get("re");
    if (q !== null && re !== null) return text(res, 400, "q or re, not both\n");
    const word = q ?? re;
    if (!word) return text(res, 400, "no q\n");
    // grep would take each line of q or re as a pattern; no line has a line
    // break.
    const names = word.includes("\n") ? [] : (await list()).filter((n) => n.endsWith(".txt"));
    const headers = { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" };
    if (names.length === 0) return reply(res, 200, headers["content-type"], "");
    // grep prints "./NAME:N:LINE"; the "./" is taken off.
    const how = q !== null ? ["-F"] : [];
    const child = spawn("grep", ["-H", "-n", ...how, "-e", word, "--", ...names.map((n) => `./${n}`)], {
      cwd: files,
      stdio: ["ignore", "pipe", "ignore"],
    });
    res.writeHead(200, headers);
    let rest = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      const lines = (rest + chunk).split("\n");
      rest = lines.pop();
      if (!res.write(lines.map((l) => `${l.slice(2)}\n`).join(""))) {
        child.stdout.pause();
        res.once("drain", () => child.stdout.resume());
      }
    });
    res.on("close", () => {
      if (child.exitCode === null) child.kill();
    });
    // 1: nothing found. Else, or when grep cannot start, the reply is cut.
    child.on("error", () => res.destroy());
    child.on("close", (code) => (code === 0 || code === 1 ? res.end() : res.destroy()));
    return;
  }

  // Task 4: GET /log?q=TEXT, "tail -f" and "grep" in a pipeline; nothing
  // with a line break in q, since no line has one. Where there is no "tail"
  // (or no "grep") on the PATH, the app does its work itself.
  if (req.method === "GET" && path === "/log") {
    const q = url.searchParams.get("q");
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
    res.flushHeaders(); // the status now, though no line may come for long
    if (q?.includes("\n")) return;
    const children = [];
    const stops = [];
    let closed = false;
    const stopAll = () => {
      closed = true;
      for (const c of children) if (c.exitCode === null && c.signalCode === null) c.kill();
      for (const stop of stops) stop();
    };
    res.on("close", stopAll);
    const fail = (e) => {
      console.error(`log: ${e.message}`);
      stopAll();
      res.end();
    };
    const hasTail = onPath("tail");
    const hasGrep = !q || onPath("grep");
    if (!hasTail) console.error("log: no tail on the PATH; the app follows the log itself");
    if (q && !hasGrep) console.error("log: no grep on the PATH; the app picks the lines itself");
    // The source of the lines: "tail -f", or the app's own follower.
    let source; // a readable stream, or null for the app's follower
    if (hasTail) {
      const tail = spawn("tail", ["-n", "+1", "-f", log], { stdio: ["ignore", "pipe", "ignore"] });
      tail.on("error", fail);
      children.push(tail);
      source = tail.stdout;
    }
    // The sink: "grep", the app's own filter, or the reply.
    let sink; // a function taking a chunk
    if (q && hasGrep) {
      const grep = spawn("grep", ["--line-buffered", "-F", "-e", q], {
        stdio: [source ?? "pipe", "pipe", "ignore"],
      });
      grep.on("error", fail);
      children.push(grep);
      grep.stdout.pipe(res);
      if (!source) {
        grep.stdin.on("error", () => {});
        sink = (chunk) => grep.stdin.write(chunk);
      }
    } else if (q) {
      let rest = "";
      sink = (chunk) => {
        const lines = (rest + chunk.toString("latin1")).split("\n");
        rest = lines.pop();
        const qb = Buffer.from(q, "utf8").toString("latin1");
        const out = lines.filter((l) => l.includes(qb)).map((l) => `${l}\n`).join("");
        if (out) res.write(Buffer.from(out, "latin1"));
      };
      if (source) source.on("data", sink);
    } else if (source) {
      source.pipe(res);
    } else {
      sink = (chunk) => res.write(chunk);
    }
    if (!source) stops.push(followFile(log, (chunk) => !closed && sink(chunk), fail));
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
