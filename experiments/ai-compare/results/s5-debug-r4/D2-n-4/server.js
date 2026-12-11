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
import { access, constants } from "node:fs/promises";
import { delimiter, join, resolve } from "node:path";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";

// Whether a command is on the PATH (some servers have no grep).
async function hasCommand(cmd) {
  for (const dir of (process.env.PATH ?? "").split(delimiter)) {
    if (!dir) continue;
    try {
      await access(join(dir, cmd), constants.X_OK);
      return true;
    } catch {}
  }
  return false;
}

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

// Task 3 with no grep: searches the files NAMES, in order, for the lines for
// which match(line) is true, and sends "NAME:N:LINE" for each as it is found,
// as grep -H -n would; stops when the client goes away.
async function searchHere(res, names, match) {
  const gone = () => res.destroyed || res.writableEnded;
  for (const name of names) {
    let rest = Buffer.alloc(0);
    let n = 0;
    try {
      const stream = createReadStream(join(files, name));
      res.once("close", () => stream.destroy());
      const lines = [];
      for await (const chunk of stream) {
        if (gone()) return;
        let buf = rest.length ? Buffer.concat([rest, chunk]) : chunk;
        let at;
        while ((at = buf.indexOf(10)) !== -1) {
          lines.push(buf.subarray(0, at));
          buf = buf.subarray(at + 1);
        }
        rest = buf;
        if (!(await sendLines(res, name, lines.splice(0), () => ++n, match))) return;
      }
      if (rest.length && !(await sendLines(res, name, [rest], () => ++n, match))) return;
    } catch {
      if (gone()) return;
      // a file gone since it was listed: as grep, go on with the others
    }
  }
  if (!gone()) res.end();
}

// Writes the lines that match; false when the client has gone away.
async function sendLines(res, name, lines, next, match) {
  let outText = "";
  for (const raw of lines) {
    const n = next();
    const line = raw.toString("utf8");
    if (match(line)) outText += `${name}:${n}:${line}\n`;
  }
  if (res.destroyed || res.writableEnded) return false;
  if (outText && !res.write(outText)) {
    await new Promise((ok) => {
      res.once("drain", ok);
      res.once("close", ok);
    });
  }
  return !(res.destroyed || res.writableEnded);
}

// A POSIX basic regular expression, with GNU grep's extensions (\| \+ \? \<
// \> \b \B \w \W \s \S), as a test of a line. One that is not valid matches
// no line, as grep then finds nothing.
function breMatcher(p) {
  const lit = (c) => c.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");
  const inSet = (c) => c.replace(/[\\\]\[^-]/g, "\\$&");
  const classes = {
    alpha: "a-zA-Z", digit: "0-9", alnum: "a-zA-Z0-9", upper: "A-Z", lower: "a-z",
    space: " \\t\\n\\r\\f\\v", blank: " \\t", punct: "!-\\/:-@\\[-`{-~",
    print: " -~", graph: "!-~", cntrl: "\\x00-\\x1f\\x7f", xdigit: "0-9A-Fa-f",
  };
  const never = () => false;
  let out = "";
  let start = true; // nothing to repeat yet: "*" is a plain character
  let repeated = false; // the last thing written is a repetition
  const atom = (a) => {
    out += a;
    start = false;
    repeated = false;
  };
  const repeat = (r) => {
    // "a**" is valid in a BRE (as "a*"), not in JavaScript: a repetition
    // just after another is left out.
    if (repeated) return;
    out += r;
    repeated = true;
  };
  const open = (a) => {
    out += a;
    start = true;
    repeated = false;
  };
  let i = 0;
  while (i < p.length) {
    const c = p[i++];
    if (c === "\\") {
      if (i >= p.length) return never;
      const d = p[i++];
      if (d === "(") open("(");
      else if (d === ")") atom(")");
      else if (d === "|") open("|");
      else if (d === "{") {
        const end = p.indexOf("\\}", i);
        if (end === -1) return never;
        const body = p.slice(i, end);
        i = end + 2;
        if (!/^\d+(,\d*)?$|^,\d+$/.test(body)) return never;
        if (start) atom(lit(`{${body}}`));
        else repeat(`{${body.startsWith(",") ? `0${body}` : body}}`);
      } else if (d === "+" || d === "?") {
        if (start) atom(lit(d));
        else repeat(d);
      } else if (/[1-9]/.test(d)) atom(`\\${d}`);
      else if (d === "<") atom("\\b(?=\\w)");
      else if (d === ">") atom("\\b(?<=\\w)");
      else if ("bBwWsS".includes(d)) atom(`\\${d}`);
      else atom(lit(d));
    } else if (c === "[") {
      let j = i;
      let set = "";
      if (p[j] === "^") {
        set = "^";
        j++;
      }
      const from = j;
      for (;;) {
        if (j >= p.length) return never;
        const e = p[j];
        if (e === "]" && j > from) {
          j++;
          break;
        }
        if (e === "[" && ":=.".includes(p[j + 1] ?? "x")) {
          const kind = p[j + 1];
          const end = p.indexOf(`${kind}]`, j + 2);
          if (end === -1) return never;
          const name = p.slice(j + 2, end);
          j = end + 2;
          if (kind !== ":") set += inSet(name);
          else if (name in classes) set += classes[name];
          else return never;
        } else if (e === "-" && j > from && p[j + 1] !== "]") {
          set += "-"; // a range
          j++;
        } else {
          set += inSet(e);
          j++;
        }
      }
      i = j;
      atom(`[${set}]`);
    } else if (c === "*") {
      if (start) atom("\\*");
      else repeat("*");
    } else if (c === "^") {
      if (start) out += "^"; // an anchor; a "*" just after is still plain
      else atom("\\^");
    } else if (c === "$") {
      const last = i === p.length || p.startsWith("\\)", i) || p.startsWith("\\|", i);
      atom(last ? "$" : "\\$");
    } else if (c === ".") atom(".");
    else atom(lit(c));
  }
  try {
    const rx = new RegExp(out, "su");
    return (line) => rx.test(line);
  } catch {
    return never;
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
    // No grep on the PATH: the search is done here instead, in the same way,
    // rather than giving an empty reply.
    let fallback = false;
    child.on("error", () => {
      if (fallback) return;
      fallback = true;
      const match = q !== null ? (line) => line.includes(q) : breMatcher(re);
      searchHere(res, names, match).catch(() => res.destroy());
    });
    child.on("close", () => {
      if (!fallback) res.end();
    });
    return;
  }

  // Task 4: GET /log?q=TEXT, "tail -f" and "grep" in a pipeline; nothing
  // with a line break in q, since no line has one.
  if (req.method === "GET" && path === "/log") {
    const q = url.searchParams.get("q");
    const grepHere = q ? await hasCommand("grep") : false;
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
    res.flushHeaders(); // the status now, though no line may come for long
    if (q?.includes("\n")) return;
    const tail = spawn("tail", ["-n", "+1", "-f", log], { stdio: ["ignore", "pipe", "ignore"] });
    const children = [tail];
    let out = tail.stdout;
    if (q && grepHere) {
      const grep = spawn("grep", ["--line-buffered", "-F", "-e", q], { stdio: [tail.stdout, "pipe", "ignore"] });
      children.push(grep);
      out = grep.stdout;
    } else if (q) {
      // No grep on the PATH: the lines are picked here.
      let rest = "";
      out = new Transform({
        transform(chunk, _enc, done) {
          const lines = (rest + chunk.toString("utf8")).split("\n");
          rest = lines.pop();
          done(null, lines.filter((l) => l.includes(q)).map((l) => `${l}\n`).join(""));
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
