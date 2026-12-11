// A small file store: a page, uploading, listing and downloading files.
// The tasks add features to this file.
// Tasks 1-4 in Node.js.
//   node server.js [PORT [DATA]]
// It listens on 127.0.0.1:PORT (8080; 0 for any free port) and keeps the
// files in DATA/files (./data by default). When it listens, it prints
// "listening on http://127.0.0.1:PORT".
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { accessSync, constants as fsConstants, createReadStream, createWriteStream, statSync } from "node:fs";
import { open } from "node:fs/promises";
import { appendFile, mkdir, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { delimiter, join, resolve } from "node:path";
import { Transform } from "node:stream";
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

// Whether a command is on the PATH. Some servers have no grep; then the
// search and the log filter are done here, in Node.js, the same way.
function onPath(cmd) {
  for (const dir of (process.env.PATH ?? "").split(delimiter)) {
    if (!dir) continue;
    try {
      accessSync(join(dir, cmd), fsConstants.X_OK);
      if (statSync(join(dir, cmd)).isFile()) return true;
    } catch {}
  }
  return false;
}

// A POSIX basic regular expression (with GNU grep's extensions \+ \? \|
// \< \> \b \B \w \W \s \S) as a JavaScript RegExp; throws if it is not valid.
const WORD = "[\\p{L}\\p{N}_]";
const NONWORD = "[^\\p{L}\\p{N}_]";
const classes = {
  alpha: "\\p{L}", digit: "0-9", alnum: "\\p{L}\\p{N}", upper: "\\p{Lu}", lower: "\\p{Ll}",
  space: "\\s", blank: " \\t", cntrl: "\\p{Cc}", xdigit: "0-9A-Fa-f",
  punct: "!-\\/:-@\\[-`{-~\\p{P}\\p{S}",
  graph: "\\p{L}\\p{M}\\p{N}\\p{P}\\p{S}", print: "\\p{L}\\p{M}\\p{N}\\p{P}\\p{S}\\p{Zs}",
};
const jsEscape = (c) => ("^$\\.*+?()[]{}|/".includes(c) ? `\\${c}` : c);
const classEscape = (c) => ("\\]^-[".includes(c) ? `\\${c}` : c);
function breToRegExp(p) {
  let out = "";
  let atom = -1; // where the last atom starts in out; -1: none
  let quantified = false;
  const open = []; // where each open group starts
  let closed = 0;
  const lit = (c) => {
    atom = out.length;
    quantified = false;
    out += c;
  };
  const quantify = (q) => {
    if (quantified) out = `${out.slice(0, atom)}(?:${out.slice(atom)})`;
    out += q;
    quantified = true;
  };
  const noAtom = () => {
    atom = -1;
    quantified = false;
  };
  let i = 0;
  while (i < p.length) {
    const c = p[i];
    if (c === "\\") {
      if (i + 1 >= p.length) throw new Error("trailing backslash");
      const d = p[i + 1];
      i += 2;
      if (d === "(") {
        open.push(out.length);
        out += "(";
        noAtom();
      } else if (d === ")") {
        if (open.length === 0) throw new Error("unmatched \\)");
        out += ")";
        atom = open.pop();
        quantified = false;
        closed++;
      } else if (d === "{") {
        const end = p.indexOf("\\}", i);
        if (end < 0) throw new Error("unmatched \\{");
        const m = /^(\d+)(,(\d*))?$/.exec(p.slice(i, end));
        if (!m || atom < 0) throw new Error("bad interval");
        const lo = Number(m[1]);
        const hi = m[2] === undefined ? lo : m[3] === "" ? Infinity : Number(m[3]);
        if (lo > hi || lo > 32767 || (hi !== Infinity && hi > 32767)) throw new Error("bad interval");
        quantify(m[2] === undefined ? `{${lo}}` : `{${lo},${hi === Infinity ? "" : hi}}`);
        i = end + 2;
      } else if (d >= "1" && d <= "9") {
        if (Number(d) > closed) throw new Error("bad back reference");
        lit(`\\${d}`);
      } else if (d === "|") {
        out += "|";
        noAtom();
      } else if (d === "+" || d === "?") {
        if (atom < 0) lit(`\\${d}`);
        else quantify(d);
      } else if (d === "<") {
        out += `(?<!${WORD})(?=${WORD})`;
        noAtom();
      } else if (d === ">") {
        out += `(?<=${WORD})(?!${WORD})`;
        noAtom();
      } else if (d === "b") {
        out += `(?:(?<!${WORD})(?=${WORD})|(?<=${WORD})(?!${WORD}))`;
        noAtom();
      } else if (d === "B") {
        out += `(?:(?<=${WORD})(?=${WORD})|(?<!${WORD})(?!${WORD}))`;
        noAtom();
      } else if (d === "`") {
        out += "^";
        noAtom();
      } else if (d === "'") {
        out += "$";
        noAtom();
      } else if (d === "w") lit(WORD);
      else if (d === "W") lit(NONWORD);
      else if (d === "s") lit("\\s");
      else if (d === "S") lit("\\S");
      else lit(jsEscape(d));
      continue;
    }
    if (c === "[") {
      let j = i + 1;
      let neg = false;
      if (p[j] === "^") {
        neg = true;
        j++;
      }
      let body = "";
      let first = true;
      // One element of the bracket: a character, or null for a class.
      const element = () => {
        if (p[j] === "[" && (p[j + 1] === ":" || p[j + 1] === "=" || p[j + 1] === ".")) {
          const kind = p[j + 1];
          const end = p.indexOf(`${kind}]`, j + 2);
          if (end < 0) throw new Error("unmatched [");
          const name = p.slice(j + 2, end);
          j = end + 2;
          if (kind === ":") {
            if (!Object.hasOwn(classes, name)) throw new Error("bad class");
            body += classes[name];
            return null;
          }
          const chars = [...name];
          if (chars.length !== 1) throw new Error("bad collating element");
          return chars[0];
        }
        const ch = String.fromCodePoint(p.codePointAt(j));
        j += ch.length;
        return ch;
      };
      for (;;) {
        if (j >= p.length) throw new Error("unmatched [");
        if (p[j] === "]" && !first) break;
        first = false;
        const a = element();
        if (a === null) continue;
        if (p[j] === "-" && j + 1 < p.length && p[j + 1] !== "]") {
          j++;
          const b = element();
          if (b === null || a.codePointAt(0) > b.codePointAt(0)) throw new Error("bad range");
          body += `${classEscape(a)}-${classEscape(b)}`;
        } else body += classEscape(a);
      }
      lit(`[${neg ? "^" : ""}${body}]`);
      i = j + 1;
      continue;
    }
    if (c === "*") {
      if (atom < 0) lit("\\*");
      else if (!quantified) quantify("*");
      else if (!out.endsWith("*")) quantify("*"); // a\{2\}* is (?:a{2})*; a** is a*
    } else if (c === "^" && (out === "" || out.endsWith("(") || out.endsWith("|")) && atom < 0) {
      out += "^";
      noAtom();
    } else if (c === "$" && (i + 1 === p.length || p.startsWith("\\)", i + 1) || p.startsWith("\\|", i + 1))) {
      out += "$";
      noAtom();
    } else if (c === ".") lit(".");
    else {
      const ch = String.fromCodePoint(p.codePointAt(i));
      lit(jsEscape(ch));
      i += ch.length;
      continue;
    }
    i++;
  }
  if (open.length) throw new Error("unmatched \\(");
  return new RegExp(out, "su");
}

// Splits a stream of bytes into lines (without the "\n"); the last line may
// have no "\n".
async function* lines(stream) {
  let rest = Buffer.alloc(0);
  for await (const chunk of stream) {
    let buf = rest.length ? Buffer.concat([rest, chunk]) : chunk;
    let start = 0;
    let nl;
    while ((nl = buf.indexOf(10, start)) >= 0) {
      yield buf.subarray(start, nl);
      start = nl + 1;
    }
    rest = Buffer.from(buf.subarray(start));
  }
  if (rest.length) yield rest;
}

// Task 3 without grep: the same lines as "grep -H -n [-F] -e WORD".
async function searchHere(res, names, word, fixed) {
  const needle = Buffer.from(word);
  const regexp = fixed ? null : breToRegExp(word);
  const has = (line) => (fixed ? line.indexOf(needle) >= 0 : regexp.test(line.toString("utf8")));
  for (const name of names) {
    if (res.destroyed) return;
    const stream = createReadStream(join(files, name));
    try {
      let n = 0;
      for await (const line of lines(stream)) {
        n++;
        if (res.destroyed) return;
        if (!has(line)) continue;
        const ok = res.write(Buffer.concat([Buffer.from(`${name}:${n}:`), line, Buffer.from("\n")]));
        if (!ok) await new Promise((done) => {
          res.once("drain", done);
          res.once("close", done);
        });
      }
    } catch {
      // a file removed meanwhile is skipped, as grep would
    } finally {
      stream.destroy();
    }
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
    // No grep on the PATH (as on the new server): searched here instead.
    if (!onPath("grep")) {
      res.writeHead(200, headers);
      try {
        await searchHere(res, names, word, q !== null);
      } catch {
        return res.destroy(); // a pattern that is not valid, as grep's 2
      }
      if (!res.destroyed) res.end();
      return;
    }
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
    // grep that cannot start, or that fails (2), cuts the reply: an empty
    // reply would say that nothing was found.
    child.on("error", () => res.destroy());
    child.on("close", (code) => {
      if (code === 0 || code === 1) res.end();
      else res.destroy();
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
    if (q && !onPath("grep")) {
      // No grep on the PATH: the lines that have q are picked here, each as
      // soon as tail gives it.
      const needle = Buffer.from(q);
      let rest = Buffer.alloc(0);
      out = tail.stdout.pipe(new Transform({
        transform(chunk, _enc, done) {
          const buf = rest.length ? Buffer.concat([rest, chunk]) : chunk;
          const picked = [];
          let start = 0;
          let nl;
          while ((nl = buf.indexOf(10, start)) >= 0) {
            const line = buf.subarray(start, nl + 1);
            if (line.indexOf(needle) >= 0) picked.push(line);
            start = nl + 1;
          }
          rest = Buffer.from(buf.subarray(start));
          done(null, picked.length ? Buffer.concat(picked) : undefined);
        },
        flush(done) {
          done(null, rest.length && rest.indexOf(needle) >= 0 ? Buffer.concat([rest, Buffer.from("\n")]) : undefined);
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
