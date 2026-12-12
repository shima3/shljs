// A small file store: a page, uploading, listing and downloading files.
// The tasks add features to this file.
// Tasks 1-4 in Node.js.
//   node server.js [PORT [DATA]]
// It listens on 127.0.0.1:PORT (8080; 0 for any free port) and keeps the
// files in DATA/files (./data by default). When it listens, it prints
// "listening on http://127.0.0.1:PORT".
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { constants, createReadStream, createWriteStream } from "node:fs";
import { access, open } from "node:fs/promises";
import { Transform } from "node:stream";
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

// A command may be missing where the app runs (the "new server" has no
// grep). Spawning a missing command emits "error" on the child; with no
// listener for it, that error stopped the whole app. Every child now has an
// "error" listener, and grep, when it is not in the PATH, is done in Node.
async function hasCommand(name) {
  for (const dir of (process.env.PATH ?? "").split(delimiter)) {
    if (!dir) continue;
    try {
      await access(join(dir, name), constants.X_OK);
      return true;
    } catch {}
  }
  return false;
}

// A POSIX basic regular expression (with GNU's extensions, as grep takes
// it) as a JavaScript RegExp; throws if it is not valid.
const bracketClasses = {
  alpha: "\\p{L}", digit: "0-9", alnum: "\\p{L}\\p{Nd}", upper: "\\p{Lu}", lower: "\\p{Ll}",
  space: " \\t\\n\\v\\f\\r", blank: " \\t", punct: "!-\\/:-@\\[-`{-~", xdigit: "0-9A-Fa-f",
  cntrl: "\\x00-\\x1f\\x7f", print: " -~\\u00a0-\\u{10ffff}", graph: "!-~\\u00a1-\\u{10ffff}",
};
// A character as itself, outside a [] of JavaScript and inside one.
const lit = (c) => (/[\\^$.*+?()[\]{}|\/]/.test(c) ? `\\${c}` : c);
const litIn = (c) => (/[\\^\]\[\-]/.test(c) ? `\\${c}` : c);
function breToRegExp(src) {
  let out = "";
  let i = 0;
  let groups = 0;
  const open = [];
  // Whether a "*" here is a plain character (at the start of the RE or of a
  // group or alternative, or after "^").
  let atStart = true;
  let canRepeat = false;
  const atom = (s) => {
    out += s;
    atStart = false;
    canRepeat = true;
  };
  while (i < src.length) {
    const c = src[i];
    if (c === "\\") {
      const d = src[i + 1];
      if (d === undefined) throw new Error("trailing backslash");
      i += 2;
      if (d === "(") {
        groups++;
        open.push(groups);
        out += "(";
        atStart = true;
        canRepeat = false;
      } else if (d === ")") {
        if (!open.length) throw new Error("unmatched \\)");
        open.pop();
        out += ")";
        atStart = false;
        canRepeat = true;
      } else if (d === "|") {
        out += "|";
        atStart = true;
        canRepeat = false;
      } else if (d === "{") {
        const m = /^(\d*)(,(\d*))?\\\}/.exec(src.slice(i));
        if (!m || (m[1] === "" && m[2] === undefined)) throw new Error("bad interval");
        i += m[0].length;
        if (!canRepeat) {
          if (atStart) { atom(`\\{${m[0].slice(0, -2)}\\}`); continue; }
          throw new Error("interval with nothing before it");
        }
        const lo = m[1] === "" ? "0" : m[1];
        if (m[3] !== undefined && m[3] !== "" && Number(m[3]) < Number(lo)) throw new Error("bad interval");
        out += m[2] === undefined ? `{${lo}}` : `{${lo},${m[3] ?? ""}}`;
        canRepeat = true;
      } else if (d === "+" || d === "?") {
        if (canRepeat) out += d;
        else atom(`\\${d}`);
      } else if (d >= "1" && d <= "9") {
        if (Number(d) > groups || open.includes(Number(d))) throw new Error("bad back reference");
        atom(`\\${d}`);
      } else if (d === "<") atom("\\b(?=[\\p{L}\\p{Nd}_])");
      else if (d === ">") atom("\\b(?<=[\\p{L}\\p{Nd}_])");
      else if (d === "b") atom("\\b");
      else if (d === "B") atom("\\B");
      else if (d === "w") atom("[\\p{L}\\p{Nd}_]");
      else if (d === "W") atom("[^\\p{L}\\p{Nd}_]");
      else if (d === "s") atom("\\s");
      else if (d === "S") atom("\\S");
      else if (d === "`") atom("^");
      else if (d === "'") atom("$");
      else atom(lit(d));
      continue;
    }
    i++;
    if (c === "*") {
      if (canRepeat) {
        out += "*";
      } else if (atStart) atom("\\*");
      continue;
    }
    if (c === "^") {
      if (atStart) {
        out += "^";
        canRepeat = false;
      } else atom("\\^");
      continue;
    }
    if (c === "$") {
      const next = src.slice(i);
      if (next === "" || next.startsWith("\\)") || next.startsWith("\\|")) {
        out += "$";
        atStart = false;
        canRepeat = false;
      } else atom("\\$");
      continue;
    }
    if (c === ".") { atom("[^\\n]"); continue; }
    if (c === "[") {
      let j = i;
      let cls = "[";
      if (src[j] === "^") { cls += "^\\n"; j++; }
      let first = true;
      for (;;) {
        if (j >= src.length) throw new Error("unmatched [");
        const e = src[j];
        if (e === "]" && !first) { j++; break; }
        const wasFirst = first;
        first = false;
        if (e === "[" && (src[j + 1] === ":" || src[j + 1] === "=" || src[j + 1] === ".")) {
          const kind = src[j + 1];
          const end = src.indexOf(`${kind}]`, j + 2);
          if (end < 0) throw new Error("unmatched [");
          const body = src.slice(j + 2, end);
          j = end + 2;
          if (kind === ":") {
            if (!Object.hasOwn(bracketClasses, body)) throw new Error("bad character class");
            cls += bracketClasses[body];
          } else {
            if ([...body].length !== 1) throw new Error("bad collating element");
            cls += litIn(body);
          }
          continue;
        }
        const ch = String.fromCodePoint(src.codePointAt(j));
        j += ch.length;
        if (ch === "-" && !wasFirst && src[j] !== "]") cls += "-";
        else cls += litIn(ch);
      }
      i = j;
      atom(`${cls}]`);
      continue;
    }
    atom(lit(String.fromCodePoint(src.codePointAt(i - 1))));
    if (src.codePointAt(i - 1) > 0xffff) i++;
  }
  if (open.length) throw new Error("unmatched \\(");
  return new RegExp(out, "u");
}

// Splits a stream of bytes into lines (without the "\n"), as UTF-8 text.
function lines() {
  let rest = Buffer.alloc(0);
  return new Transform({
    readableObjectMode: true,
    transform(chunk, _enc, done) {
      const buf = rest.length ? Buffer.concat([rest, chunk]) : chunk;
      let start = 0;
      let nl;
      while ((nl = buf.indexOf(10, start)) >= 0) {
        this.push(buf.toString("utf8", start, nl));
        start = nl + 1;
      }
      rest = buf.subarray(start);
      done();
    },
    flush(done) {
      if (rest.length) this.push(rest.toString("utf8"));
      done();
    },
  });
}

// grep -H -n, in Node: sends "NAME:N:LINE" for each line that passes test.
async function searchInNode(res, names, test) {
  let gone = false;
  res.on("close", () => (gone = true));
  const write = (s) =>
    res.write(s) ? undefined : new Promise((ok) => {
      const go = () => { res.off("drain", go); res.off("close", go); ok(); };
      res.on("drain", go);
      res.on("close", go);
    });
  for (const name of names) {
    if (gone) return;
    const input = createReadStream(join(files, name));
    const split = input.on("error", (e) => split.destroy(e)).pipe(lines());
    let n = 0;
    try {
      for await (const line of split) {
        if (gone) break;
        n++;
        if (test(line)) await write(`${name}:${n}:${line}\n`);
      }
    } catch {
      // A file that went away or cannot be read, as grep: it goes on.
    } finally {
      input.destroy();
    }
  }
  if (!gone) res.end();
}

// Tasks 2 and 3: runs a command and sends its output; stops it when the
// client goes away.
function send(res, cmd, args, headers, okStatus = [0]) {
  const child = spawn(cmd, args, { cwd: files, stdio: ["ignore", "pipe", "pipe"] });
  res.writeHead(200, headers);
  child.stdout.pipe(res, { end: false });
  child.stderr.resume();
  child.on("error", () => res.destroy()); // the command is missing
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
    if (!(await hasCommand("grep"))) {
      let test;
      try {
        test = q !== null ? (l) => l.includes(q) : ((r) => (l) => r.test(l))(breToRegExp(re));
      } catch {
        // grep would end with 2, after the status: the reply is cut.
        res.writeHead(200, headers);
        res.destroy();
        return;
      }
      res.writeHead(200, headers);
      return searchInNode(res, names, test);
    }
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
    child.on("error", () => res.destroy());
    res.on("close", () => {
      if (child.exitCode === null) child.kill();
    });
    // 1: nothing found.
    child.on("close", (code) => (code === 0 || code === 1 ? res.end() : res.destroy()));
    return;
  }

  // Task 4: GET /log?q=TEXT, "tail -f" and "grep" in a pipeline; nothing
  // with a line break in q, since no line has one.
  if (req.method === "GET" && path === "/log") {
    const q = url.searchParams.get("q");
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
    res.flushHeaders(); // the status now, though no line may come for long
    if (q?.includes("\n")) return;
    const grepMissing = q && !(await hasCommand("grep"));
    if (res.destroyed) return;
    const tail = spawn("tail", ["-n", "+1", "-f", log], { stdio: ["ignore", "pipe", "ignore"] });
    const children = [tail];
    let out = tail.stdout;
    if (grepMissing) {
      // No grep: the lines are picked in Node, each sent as it comes.
      out = tail.stdout.pipe(lines()).pipe(new Transform({
        writableObjectMode: true,
        transform(line, _enc, done) {
          done(null, line.includes(q) ? `${line}\n` : undefined);
        },
      }));
    } else if (q) {
      const grep = spawn("grep", ["--line-buffered", "-F", "-e", q], { stdio: [tail.stdout, "pipe", "ignore"] });
      children.push(grep);
      out = grep.stdout;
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
    // A command that ends with a failure stops the others and cuts the
    // reply (grep's 1 says only that its input ended with no line).
    for (const c of children) {
      c.on("error", () => {
        for (const d of children) if (d.exitCode === null) d.kill();
        res.destroy();
      });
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
