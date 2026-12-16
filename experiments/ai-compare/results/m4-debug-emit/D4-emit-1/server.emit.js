import * as __shljs from "file:///Users/shima/ai-compare-runs/m4-debug-emit/D4-emit-1/node_modules/@shima3/shljs/src/runtime.js"; const __shljs_file = "server.shljs"; // A small file store: a page, uploading, listing and downloading files.
// The tasks add features to this file.
// Tasks 1-4 in ShlJS.
//   shljs server.shljs [PORT [DATA]]
// It listens on 127.0.0.1:PORT (8080; 0 for any free port) and keeps the
// files in DATA/files (./data by default). When it listens, it prints
// "listening on http://127.0.0.1:PORT".
import { createServer } from "node:http";
import { createReadStream, createWriteStream } from "node:fs";
import { appendFile, mkdir, open, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { StringDecoder } from "node:string_decoder";
import { join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { ShellError } from "shljs";

const port = Number(process.argv[2] ?? 8080);
const data = resolve(process.argv[3] ?? "data");
const files = join(data, "files");
const thumbs = join(data, "thumbs");
await mkdir(files, { recursive: true });
await mkdir(thumbs, { recursive: true });
// Task 4: the log, made if it is not there.
const log = join(data, "log.txt");
await writeFile(log, "", { flag: "a" });
// Whether there is a tail command. Some servers have none (the PATH of the
// new one has no tail); then GET /log follows the log with follow, below.
let hasTail = true;
try {
  await __shljs.run(__shljs_file, 29, ["tail", "-n", "0", __shljs.v((log))], []);
} catch (e) {
  if (!(e instanceof ShellError && e.status === 127)) throw e;
  hasTail = false;
  console.error("no tail command: GET /log follows the log without it");
}

// "tail -n +1 -f FILE" for a server without tail: the lines of the file,
// then each line as it is added. It ends when its reader stops (the client
// went away: put throws ReaderStopped) or when stop() says so.
const follow = (file, stop) => __shljs.commandValue(async function follow(args, input, output) {
  const fh = await open(file, "r");
  const decoder = new StringDecoder("utf8");
  const buffer = Buffer.alloc(65536);
  let position = 0;
  let rest = "";
  try {
    while (!stop()) {
      const { bytesRead } = await fh.read(buffer, 0, buffer.length, position);
      if (bytesRead === 0) {
        await new Promise((ok) => setTimeout(ok, 100));
        continue;
      }
      position += bytesRead;
      rest += decoder.write(buffer.subarray(0, bytesRead));
      const lines = rest.split("\n");
      rest = lines.pop();
      for await (const line of lines) await output.put(line);
    }
  } finally {
    await fh.close();
  }
});

// Task 1: makes the thumbnail of a file, or removes it; true if made.
async function thumbnail(name) {
  const thumb = join(thumbs, `${name}.png`);
  await __shljs.run(__shljs_file, 66, ["rm", "-f", __shljs.v((thumb))], []);
  if (!/\.(png|jpe?g|gif)$/i.test(name)) return false;
  const tmp = join(thumbs, `.tmp-${process.pid}-${Date.now()}-${Math.random()}.png`);
  // The image comes from the standard input ("-"), so that no character of
  // the name (a leading "-", "%", ":") means anything to magick; "[0]" for
  // the first frame of a GIF.
  try {
    await __shljs.run(__shljs_file, 73, ["magick", "-[0]", "-thumbnail", "128x128>", (`png:${tmp}`)], [{ fd: 0, op: "<", target: __shljs.v((join(files, name))) }, { fd: 2, op: ">", target: "/dev/null" }]);
  } catch (e) {
    // A failure (magick not on the PATH, or a file it cannot read) is
    // written; the upload still succeeds.
    console.error(`thumbnail of ${JSON.stringify(name)}: ${e.message}`);
    await __shljs.run(__shljs_file, 78, ["rm", "-f", __shljs.v((tmp))], []);
    return false;
  }
  await __shljs.run(__shljs_file, 81, ["mv", __shljs.v((tmp)), __shljs.v((thumb))], []);
  return true;
}

// Task 2: zip writes to the reply; when the client goes away, "> ${res}"
// stops it. A failure (zip not on the PATH, say) throws, and the reply is
// cut (the catch at the end).
async function sendZip(res, names) {
  res.writeHead(200, { "content-type": "application/zip", "content-disposition": 'attachment; filename="files.zip"' });
  // -nw: no wildcards; -j: the names without the folder; "--" against a
  // leading "-".
  await __shljs.run(__shljs_file, 92, ["zip", "-q", "-nw", "-j", "-", "--", __shljs.v((names.map((n) => join(files, n))))], [{ fd: 1, op: ">", target: __shljs.v((res)) }]);
  res.end();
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

  if (req.method === "GET" && path === "/") return await page(res);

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
    return await sendZip(res, names);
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
    const how = q !== null ? ["-F"] : [];
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
    if (names.length === 0) return res.end();
    // grep prints "NAME:N:LINE", run in the folder of the files. 1: nothing
    // found. Any other failure (grep not on the PATH, say) throws, and the
    // reply is cut (the catch at the end).
    try {
      await __shljs.run(__shljs_file, 217, [__shljs.builtin("env"), "-C", __shljs.v((files)), "grep", "-H", "-n", __shljs.v((how)), "-e", __shljs.v((word)), "--", __shljs.v((names))], [{ fd: 1, op: ">", target: __shljs.v((res)) }]);
    } catch (e) {
      if (!(e instanceof ShellError && e.status === 1)) throw e;
    }
    return res.end();
  }

  // Task 4: GET /log?q=TEXT. When the client goes away, "> ${res}" stops
  // tail and grep. Nothing with a line break in q, since no line has one.
  if (req.method === "GET" && path === "/log") {
    const q = url.searchParams.get("q");
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
    res.flushHeaders(); // the status now, though no line may come for long
    if (q?.includes("\n")) return;
    // A failure (tail or grep not on the PATH, say) is written, not hidden.
    try {
      if (hasTail) {
        if (q) { await __shljs.run(__shljs_file, 234, ["tail", "-n", "+1", "-f", __shljs.v((log))], [], [[["grep", "--line-buffered", "-F", "-e", __shljs.v((q))], [{ fd: 1, op: ">", target: __shljs.v((res)) }]]]); }
        else { await __shljs.run(__shljs_file, 235, ["tail", "-n", "+1", "-f", __shljs.v((log))], [{ fd: 1, op: ">", target: __shljs.v((res)) }]); }
      } else {
        const gone = () => res.destroyed || res.writableEnded;
        const lines = follow(log, gone);
        if (q) { await __shljs.run(__shljs_file, 239, [__shljs.v((lines))], [], [[["grep", "--line-buffered", "-F", "-e", __shljs.v((q))], [{ fd: 1, op: ">", target: __shljs.v((res)) }]]]); }
        else { await __shljs.run(__shljs_file, 240, [__shljs.v((lines))], [{ fd: 1, op: ">", target: __shljs.v((res)) }]); }
      }
    } catch (e) {
      console.error(`GET /log: ${e.message}`);
    }
    return res.end();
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
