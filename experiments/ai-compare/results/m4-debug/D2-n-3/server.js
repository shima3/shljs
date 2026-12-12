// A small file store: a page, uploading, listing and downloading files.
// The tasks add features to this file.
// Tasks 1-4 in Node.js.
//   node server.js [PORT [DATA]]
// It listens on 127.0.0.1:PORT (8080; 0 for any free port) and keeps the
// files in DATA/files (./data by default). When it listens, it prints
// "listening on http://127.0.0.1:PORT".
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { open } from "node:fs/promises";
import { appendFile, mkdir, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { delimiter, join, resolve } from "node:path";
import { Transform } from "node:stream";
import { accessSync, constants } from "node:fs";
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
    child.on("error", () => done(false));
    child.on("close", (code) => done(code === 0));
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

// When the "grep" command is not on the PATH (a server may lack it), the
// same search is done in Node: these turn q or re into a test of a line.

// A POSIX basic regular expression (with GNU grep's "\+", "\?", "\|", "\<",
// "\>", "\b", "\w"...) as a JavaScript RegExp; throws when it is not valid,
// as grep then fails.
function breToRegExp(p) {
  const syntax = /[\^$\\.*+?()[\]{}|\/]/;
  const lit = (c) => (syntax.test(c) ? `\\${c}` : c);
  const classes = {
    alpha: "\\p{L}", digit: "0-9", alnum: "\\p{L}\\p{N}", upper: "\\p{Lu}", lower: "\\p{Ll}",
    space: "\\s", blank: " \\t", punct: "\\p{P}\\p{S}", cntrl: "\\p{Cc}", xdigit: "0-9A-Fa-f",
    print: "\\P{C}", graph: "\\p{L}\\p{M}\\p{N}\\p{P}\\p{S}",
  };
  let out = "";
  let i = 0;
  let atStart = true; // where "*" is a plain character and "^" an anchor
  let quantified = false; // the last item was a "*" or an interval
  let groups = 0;
  let open = 0;
  const atEnd = (j) => j >= p.length || p.startsWith("\\)", j) || p.startsWith("\\|", j);
  while (i < p.length) {
    const c = p[i];
    let start = false;
    let quant = false;
    if (c === "\\") {
      const n = p[i + 1];
      if (n === undefined) throw new Error("trailing backslash");
      i += 2;
      if (n === "(") { out += "("; groups++; open++; start = true; }
      else if (n === ")") { if (!open) throw new Error("unmatched \\)"); out += ")"; open--; }
      else if (n === "|") { out += "|"; start = true; }
      else if (n === "{") {
        const m = /^(\d+)(,(\d*))?\\\}/.exec(p.slice(i));
        if (!m || atStart) throw new Error("bad interval");
        i += m[0].length;
        if (!quantified) out += `{${m[1]}${m[2] ? `,${m[3]}` : ""}}`;
        quant = true;
      } else if (n === "+" || n === "?") {
        if (atStart) out += lit(n);
        else { if (!quantified) out += n; quant = true; }
      } else if (/[1-9]/.test(n)) {
        if (Number(n) > groups) throw new Error("bad back reference");
        out += `\\${n}`;
      } else if (n === "<") out += "\\b(?=[\\p{L}\\p{N}_])";
      else if (n === ">") out += "\\b(?<=[\\p{L}\\p{N}_])";
      else if (/[bBwWsS]/.test(n)) out += `\\${n}`;
      else if (n === "`") out += "^";
      else if (n === "'") out += "$";
      else out += lit(n);
    } else if (c === "[") {
      let j = i + 1;
      let set = "";
      if (p[j] === "^") { set += "^"; j++; }
      let first = true;
      for (;;) {
        if (j >= p.length) throw new Error("unmatched [");
        const d = p[j];
        if (d === "]" && !first) { j++; break; }
        if (d === "[" && /[:=.]/.test(p[j + 1] ?? "")) {
          const k = p.indexOf(`${p[j + 1]}]`, j + 2);
          if (k < 0) throw new Error("unmatched [");
          const body = p.slice(j + 2, k);
          if (p[j + 1] === ":") {
            if (!(body in classes)) throw new Error("bad class");
            set += classes[body];
          } else set += [...body].map((x) => `\\${x}`.replace(/^\\(\w)$/, "$1")).join("");
          j = k + 2;
        } else if (d === "-" && !first && p[j + 1] !== "]") {
          set += "-";
          j++;
        } else {
          set += /[\\\]\[^\-]/.test(d) ? `\\${d}` : d;
          j++;
        }
        first = false;
      }
      out += `[${set}]`;
      i = j;
    } else if (c === "*") {
      if (atStart) out += "\\*";
      else { if (!quantified) out += "*"; quant = true; }
      i++;
    } else if (c === "^") {
      out += atStart ? "^" : "\\^";
      start = atStart;
      i++;
    } else if (c === "$") {
      out += atEnd(i + 1) ? "$" : "\\$";
      i++;
    } else if (c === ".") {
      out += ".";
      i++;
    } else {
      const cp = String.fromCodePoint(p.codePointAt(i));
      out += lit(cp);
      i += cp.length;
    }
    atStart = start;
    quantified = quant;
  }
  if (open) throw new Error("unmatched \\(");
  return new RegExp(out, "u");
}

// A test of a line (a Buffer, without its "\n"): q is plain text, re a BRE.
function lineTest(q, re) {
  if (q !== null) {
    const b = Buffer.from(q);
    return (line) => line.includes(b);
  }
  const r = breToRegExp(re);
  return (line) => r.test(line.toString("utf8"));
}

// Calls each(line) for the lines (Buffers, without "\n") of a stream; a
// last line without "\n" counts too. each may return a Promise to wait for.
async function eachLine(stream, each) {
  let rest = Buffer.alloc(0);
  for await (const chunk of stream) {
    let buf = rest.length ? Buffer.concat([rest, chunk]) : chunk;
    let at;
    while ((at = buf.indexOf(10)) >= 0) {
      await each(buf.subarray(0, at));
      buf = buf.subarray(at + 1);
    }
    rest = Buffer.from(buf);
  }
  if (rest.length) await each(rest);
}

// Writes to res, waiting while its buffer is full; false if it closed.
function write(res, data) {
  if (res.destroyed) return Promise.resolve(false);
  if (res.write(data)) return Promise.resolve(true);
  return new Promise((done) => {
    const go = () => { res.off("close", go); res.off("drain", go); done(!res.destroyed); };
    res.once("drain", go);
    res.once("close", go);
  });
}

// Task 3 without grep: the files in order, the lines of each in order.
async function searchInNode(res, names, q, re) {
  let test;
  try {
    test = lineTest(q, re);
  } catch {
    return res.end(); // as grep, an invalid pattern finds nothing
  }
  for (const name of names) {
    if (res.destroyed) return;
    const stream = createReadStream(join(files, name));
    let n = 0;
    try {
      await eachLine(stream, async (line) => {
        n++;
        if (!test(line)) return;
        const ok = await write(res, Buffer.concat([Buffer.from(`${name}:${n}:`), line, Buffer.from("\n")]));
        if (!ok) throw new Error("client went away");
      });
    } catch {
      stream.destroy();
      if (res.destroyed) return;
    }
  }
  if (!res.destroyed) res.end();
}

// Whether a command is on the PATH.
function onPath(cmd) {
  for (const d of (process.env.PATH ?? "").split(delimiter)) {
    if (!d) continue;
    try {
      accessSync(join(d, cmd), constants.X_OK);
      return true;
    } catch {}
  }
  return false;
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
    // grep is not on the PATH (as on the new server): it used to be ignored,
    // so that every search found nothing. The search is then done in Node.
    let failed = false;
    child.on("error", (e) => {
      failed = true;
      if (e.code === "ENOENT") searchInNode(res, names, q, re).catch(() => res.destroy());
      else res.destroy();
    });
    child.on("close", () => {
      if (!failed) res.end();
    });
    return;
  }

  // Task 4: GET /log?q=TEXT, "tail -f" and "grep" in a pipeline; nothing
  // with a line break in q, since no line has one.
  if (req.method === "GET" && path === "/log") {
    const q = url.searchParams.get("q");
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
    res.flushHeaders(); // the status now, though no line may come for long
    if (q?.includes("\n")) return;
    const tail = spawn("tail", ["-n", "+1", "-f", log], { stdio: ["ignore", "pipe", "ignore"] });
    const children = [tail];
    let out = tail.stdout;
    if (q && onPath("grep")) {
      const grep = spawn("grep", ["--line-buffered", "-F", "-e", q], { stdio: [tail.stdout, "pipe", "ignore"] });
      children.push(grep);
      out = grep.stdout;
    } else if (q) {
      // No grep on the PATH: the lines are picked in Node.
      const b = Buffer.from(q);
      let rest = Buffer.alloc(0);
      out = new Transform({
        transform(chunk, _enc, done) {
          const buf = Buffer.concat([rest, chunk]);
          const at = buf.lastIndexOf(10) + 1;
          rest = Buffer.from(buf.subarray(at));
          const lines = [];
          let from = 0;
          for (let k = buf.indexOf(10); k >= 0 && k < at; k = buf.indexOf(10, from)) {
            const line = buf.subarray(from, k + 1);
            if (line.subarray(0, -1).includes(b)) lines.push(line);
            from = k + 1;
          }
          done(null, Buffer.concat(lines));
        },
      });
      tail.stdout.pipe(out);
    }
    // The reply ends when the output has and every command has ended well.
    let ended = 0;
    let outEnded = false;
    const finish = () => {
      if (outEnded && ended === children.length && !res.destroyed && !res.writableEnded) res.end();
    };
    out.on("end", () => {
      outEnded = true;
      finish();
    });
    out.pipe(res, { end: false });
    // A command that cannot start (not on the PATH) stops the others and
    // cuts the reply.
    for (const c of children) {
      c.on("error", () => {
        for (const d of children) if (d.exitCode === null) d.kill();
        res.destroy();
      });
      // So does a command that ends with a failure (grep's 1 says only that
      // its input ended with no line).
      c.on("exit", (code) => {
        if (res.destroyed || res.writableEnded) return;
        if (code === 0 || (c !== tail && code === 1)) {
          ended++;
          finish();
          return;
        }
        for (const d of children) if (d.exitCode === null) d.kill();
        res.destroy();
      });
    }
    res.on("close", () => {
      for (const c of children) if (c.exitCode === null) c.kill();
    });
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
