// A small file store: a page, uploading, listing and downloading files.
// The tasks add features to this file.
//   node server.js [PORT [DATA]]
// It listens on 127.0.0.1:PORT (8080; 0 for any free port) and keeps the
// files in DATA/files (./data by default). When it listens, it prints
// "listening on http://127.0.0.1:PORT".
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { appendFile, mkdir, readdir, rename, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";

const port = Number(process.argv[2] ?? 8080);
const data = resolve(process.argv[3] ?? "data");
const files = join(data, "files");
await mkdir(files, { recursive: true });
// The log: one line "TIME upload NAME BYTES" for each upload. Made, empty,
// if it is not there ("wx" leaves one that is).
const log = join(data, "log.txt");
await writeFile(log, "", { flag: "wx" }).catch((e) => {
  if (e.code !== "EEXIST") throw e;
});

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
    const { size } = await stat(tmp);
    await rename(tmp, join(files, name));
    await appendFile(log, `${new Date().toISOString()} upload ${JSON.stringify(name)} ${size}\n`);
    return json(res, 201, { name });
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

  // GET /search?q=TEXT: the lines of the .txt files that have TEXT (plain
  // text, case counts), as NAME:N:LINE, sent while grep finds them.
  if (req.method === "GET" && path === "/search") {
    const q = url.searchParams.get("q");
    if (!q) return text(res, 400, "no q\n");
    const names = (await list()).filter((n) => n.endsWith(".txt"));
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
    if (names.length === 0 || res.destroyed) return res.end();
    // -F: plain text; -H -n: NAME:N:; -a: lines even of files that look
    // binary; -s: no message for a file gone meanwhile; --line-buffered:
    // each line as soon as it is found; "--" so that names may start with "-".
    const grep = spawn("grep", ["-F", "-H", "-n", "-a", "-s", "--line-buffered", "-e", q, "--", ...names], {
      cwd: files,
      env: { ...process.env, LC_ALL: "C" },
      stdio: ["ignore", "pipe", "ignore"],
    });
    let done = false;
    const stop = () => {
      if (!done) grep.kill("SIGKILL");
    };
    res.on("close", stop);
    grep.on("error", () => {
      done = true;
      res.destroy();
    });
    grep.stdout.pipe(res, { end: false });
    grep.on("close", (code) => {
      done = true;
      res.off("close", stop);
      // 0: lines found, 1: none; 2 is an error, but what was found is sent.
      res.end();
    });
    return;
  }

  // GET /log[?q=TEXT]: the lines of the log, then each new one, from
  // "tail -F"; with TEXT, only those that have it, from grep. It goes on
  // until the client goes away; then tail and grep are killed.
  if (req.method === "GET" && path === "/log") {
    const q = url.searchParams.get("q");
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
    res.flushHeaders();
    if (res.destroyed) return;
    const procs = [];
    const kill = () => {
      for (const p of procs) if (p.exitCode === null && p.signalCode === null) p.kill("SIGKILL");
    };
    res.on("close", kill);
    const tail = spawn("tail", ["-n", "+1", "-F", "--", log], { stdio: ["ignore", "pipe", "ignore"] });
    procs.push(tail);
    let out = tail.stdout;
    if (q) {
      const grep = spawn("grep", ["-F", "-a", "--line-buffered", "-e", q], {
        env: { ...process.env, LC_ALL: "C" },
        stdio: [tail.stdout, "pipe", "ignore"],
      });
      procs.push(grep);
      out = grep.stdout;
    }
    for (const p of procs) {
      p.on("error", () => res.destroy());
      // tail -F does not end by itself: if one ends, so does the reply.
      p.on("close", () => {
        kill();
        res.end();
      });
    }
    out.pipe(res, { end: false });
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
