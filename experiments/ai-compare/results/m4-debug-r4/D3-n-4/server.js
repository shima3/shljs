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
import { appendFile, mkdir, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { delimiter, join, resolve } from "node:path";
import { Transform } from "node:stream";
import { once } from "node:events";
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

// Whether a command is on the PATH. Some servers lack a command (grep on the
// new server); spawning one that is not there emits "error", which, with no
// listener, would end the whole app.
async function hasCommand(cmd) {
  for (const d of (process.env.PATH ?? "").split(delimiter)) {
    if (!d) continue;
    try {
      await access(join(d, cmd), constants.X_OK);
      return true;
    } catch {}
  }
  return false;
}

// When grep is not there: a POSIX basic regular expression (with GNU's
// \+ \? \| \< \> \b \B \w \W \s \S) as a JavaScript RegExp. Throws on a
// bad one, as grep fails on it.
const classes = {
  alpha: "a-zA-Z", digit: "0-9", alnum: "0-9a-zA-Z", upper: "A-Z", lower: "a-z",
  space: " \\t\\n\\r\\f\\v", blank: " \\t", punct: "!-\\/:-@\\[-`{-~", print: " -~", graph: "!-~",
  cntrl: "\\x00-\\x1f\\x7f", xdigit: "0-9A-Fa-f",
};
const inSet = (c) => (/[\\\][^\-\/]/.test(c) ? `\\${c}` : c);
function breToRegExp(bre) {
  const special = /[\\^$.*+?()[\]{}|\/]/;
  const lit = (c) => (special.test(c) ? `\\${c}` : c);
  let out = "";
  let i = 0;
  let groups = 0;
  const open = [];
  let start = true; // where "*" is literal and "^" an anchor
  let atom = false; // whether there is something for "*" or "\{" to repeat
  while (i < bre.length) {
    const c = bre[i];
    const wasStart = start;
    start = false;
    if (c === "\\") {
      const d = bre[i + 1];
      if (d === undefined) throw new Error("trailing backslash");
      i += 2;
      if (d === "(") {
        out += "(";
        open.push(++groups);
        start = true;
        atom = false;
      } else if (d === ")") {
        if (!open.length) throw new Error("unmatched \\)");
        open.pop();
        out += ")";
        atom = true;
      } else if (d === "|") {
        out += "|";
        start = true;
        atom = false;
      } else if (d === "{") {
        const m = /^(\d+)(,(\d*))?\\\}/.exec(bre.slice(i));
        if (!m) throw new Error("bad interval");
        if (!atom) {
          if (!wasStart) throw new Error("interval with nothing before it");
          out += "\\{";
          atom = true;
          continue;
        }
        if (m[3] !== undefined && m[3] !== "" && Number(m[3]) < Number(m[1])) throw new Error("bad interval");
        out += `{${m[1]}${m[2] ?? ""}}`;
        i += m[0].length;
      } else if (d >= "1" && d <= "9") {
        if (Number(d) > groups || open.includes(Number(d))) throw new Error("bad back reference");
        out += `\\${d}`;
        atom = true;
      } else if (d === "+" || d === "?") {
        if (atom) out += d;
        else {
          out += lit(d);
          atom = true;
        }
      } else if (d === "<") {
        out += "\\b(?=\\w)";
        atom = false;
      } else if (d === ">") {
        out += "\\b(?<=\\w)";
        atom = false;
      } else if ("bBwWsS".includes(d)) {
        out += `\\${d}`;
        atom = !"bB".includes(d);
      } else {
        out += lit(d);
        atom = true;
      }
    } else if (c === "*") {
      i++;
      if (wasStart || !atom) {
        out += "\\*";
        atom = true;
      } else out += "*";
    } else if (c === "^") {
      i++;
      if (wasStart) {
        out += "^";
        start = true;
        atom = false;
      } else {
        out += "\\^";
        atom = true;
      }
    } else if (c === "$") {
      i++;
      const next = bre.slice(i, i + 2);
      if (i === bre.length || next === "\\)" || next === "\\|") {
        out += "$";
        atom = false;
      } else {
        out += "\\$";
        atom = true;
      }
    } else if (c === ".") {
      i++;
      out += ".";
      atom = true;
    } else if (c === "[") {
      i++;
      let set = "";
      let neg = false;
      if (bre[i] === "^") {
        neg = true;
        i++;
      }
      let first = true;
      for (;;) {
        const e = bre[i];
        if (e === undefined) throw new Error("unmatched [");
        if (e === "]" && !first) {
          i++;
          break;
        }
        first = false;
        if (e === "[" && ":=.".includes(bre[i + 1] ?? "x")) {
          const kind = bre[i + 1];
          const end = bre.indexOf(`${kind}]`, i + 2);
          if (end < 0) throw new Error("unmatched [");
          const name = bre.slice(i + 2, end);
          i = end + 2;
          if (kind === ":") {
            if (!(name in classes)) throw new Error("bad class");
            set += classes[name];
          } else set += [...name].map(inSet).join("");
          continue;
        }
        i++;
        if (e === "-" && set !== "" && bre[i] !== "]") set += "-";
        else set += inSet(e);
      }
      out += neg ? `[^${set}\\n]` : `[${set}]`;
      atom = true;
    } else {
      i++;
      out += lit(c);
      atom = true;
    }
  }
  if (open.length) throw new Error("unmatched \\(");
  return new RegExp(out, "u");
}

// When grep is not there: the search of Task 3 in Node.js, with the same
// output, sent as it is found; it stops when the client goes away.
async function searchHere(res, names, test) {
  for (const name of names) {
    if (res.destroyed) return;
    const input = createReadStream(join(files, name), { encoding: "utf8" });
    let n = 0;
    let rest = "";
    const lines = async (all) => {
      for (const line of all) {
        n++;
        if (test(line) && !res.write(`${name}:${n}:${line}\n`)) {
          await Promise.race([once(res, "drain"), once(res, "close")]);
        }
        if (res.destroyed) return;
      }
    };
    try {
      for await (const chunk of input) {
        const all = (rest + chunk).split("\n");
        rest = all.pop();
        await lines(all);
        if (res.destroyed) return;
      }
      if (rest !== "") await lines([rest]);
    } finally {
      input.destroy();
    }
  }
}

// Tasks 2 and 3: runs a command and sends its output; stops it when the
// client goes away.
function send(res, cmd, args, headers, okStatus = [0]) {
  const child = spawn(cmd, args, { cwd: files, stdio: ["ignore", "pipe", "pipe"] });
  res.writeHead(200, headers);
  child.stdout.pipe(res, { end: false });
  child.stderr.resume();
  child.on("error", () => res.destroy()); // the command is not there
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
    if (!(await hasCommand("grep"))) {
      let test;
      if (q !== null) test = (line) => line.includes(q);
      else {
        let r;
        try {
          r = breToRegExp(re);
        } catch {
          return text(res, 400, "bad re\n");
        }
        test = (line) => r.test(line);
      }
      res.writeHead(200, headers);
      try {
        await searchHere(res, names, test);
        if (!res.destroyed) res.end();
      } catch {
        res.destroy();
      }
      return;
    }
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
    child.on("error", () => res.destroy()); // grep is not there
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
    const grepHere = q && !(await hasCommand("grep"));
    if (res.destroyed) return;
    const tail = spawn("tail", ["-n", "+1", "-f", log], { stdio: ["ignore", "pipe", "ignore"] });
    const children = [tail];
    let out = tail.stdout;
    if (grepHere) {
      // No grep on this server: the lines are picked here, each sent as
      // soon as it comes.
      let rest = "";
      out = tail.stdout.pipe(new Transform({
        decodeStrings: false,
        transform(chunk, _enc, done) {
          const lines = (rest + chunk).split("\n");
          rest = lines.pop();
          done(null, lines.filter((l) => l.includes(q)).map((l) => `${l}\n`).join(""));
        },
        flush(done) {
          done(null, rest.includes(q) ? `${rest}\n` : "");
        },
      }));
      tail.stdout.setEncoding("utf8");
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
        // a command that is not there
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
