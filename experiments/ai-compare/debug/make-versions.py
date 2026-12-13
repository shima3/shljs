#!/usr/bin/env python3
# Makes debug/D1 to D9 from debug/base: one planted mistake in each, in the
# N version (server.js) and the ShlJS version (server.shljs), each taken
# from an app that the AI wrote in 5.35 (D1 to D4; docs/PLAN-ja.md 5.37,
# stage 2) or from a real project (D5 to D8; shima3/shljs#155).
# A comment that points at the mistake goes from both versions alike.
#   python3 debug/make-versions.py
import os, shutil, sys

here = os.path.dirname(os.path.abspath(__file__))

def edit(text, pairs, where):
    for old, new in pairs:
        if text.count(old) != 1:
            sys.exit(f"{where}: not once: {old[:70]!r}")
        text = text.replace(old, new)
    return text

N_GREP_END = '''    // 1: nothing found. Else, or when grep cannot start, the reply is cut.
    child.on("error", () => res.destroy());
    child.on("close", (code) => (code === 0 || code === 1 ? res.end() : res.destroy()));'''
S_GREP_END = '''    // grep prints "NAME:N:LINE", run in the folder of the files. 1: nothing
    // found. Any other failure (grep not on the PATH, say) throws, and the
    // reply is cut (the catch at the end).
    try {
      $ env -C ${files} grep -H -n ${how} -e ${word} -- ${names} > ${res}
    } catch (e) {
      if (!(e instanceof ShellError && e.status === 1)) throw e;
    }'''
N_LINE_BREAK = '''    // grep would take each line of q or re as a pattern; no line has a line
    // break.
    const names = word.includes("\\n") ? [] : (await list()).filter((n) => n.endsWith(".txt"));'''
LOG_LINE_BREAK = '''    if (q?.includes("\\n")) return;
'''
LOG_COMMENT = '''  // Task 4: GET /log?q=TEXT. When the client goes away, "> ${res}" stops
  // tail and grep. Nothing with a line break in q, since no line has one.'''

CREATE_SERVER = '''const server = createServer((req, res) => {'''
UNHANDLED = '''process.on("unhandledRejection", (e) => console.error(e));

'''
S_IMPORT = '''import { ShellError } from "shljs";'''
S_IMPORT_STREAM = '''import { DataStream, ShellError } from "shljs";'''

versions = {
    # D1: a line break in the text goes to grep, which takes each line as a
    # pattern (N 3, ShlJS 11 apps; tasks 3 and 4).
    "D1": {
        "n": [
            (N_LINE_BREAK, '''    const names = (await list()).filter((n) => n.endsWith(".txt"));'''),
            (LOG_LINE_BREAK, ""),
            ('''  // Task 4: GET /log?q=TEXT, "tail -f" and "grep" in a pipeline; nothing
  // with a line break in q, since no line has one.''', '''  // Task 4: GET /log?q=TEXT, "tail -f" and "grep" in a pipeline.'''),
        ],
        "shljs": [
            (N_LINE_BREAK, '''    const names = (await list()).filter((n) => n.endsWith(".txt"));'''),
            (LOG_LINE_BREAK, ""),
            (LOG_COMMENT, '''  // Task 4: GET /log?q=TEXT. When the client goes away, "> ${res}" stops
  // tail and grep.'''),
        ],
    },
    # D2: how grep ended is not looked at; a failure ends as a 200, as if
    # nothing were found (N 7: N123 and others, N312's handler; ShlJS 3:
    # S34-4 and others).
    "D2": {
        "n": [(N_GREP_END, '''    child.on("error", () => {});
    child.on("close", () => res.end());''')],
        "shljs": [(S_GREP_END, '''    // grep prints "NAME:N:LINE", run in the folder of the files.
    try {
      $ env -C ${files} grep -H -n ${how} -e ${word} -- ${names} > ${res}
    } catch (e) {
      if (!(e instanceof ShellError)) throw e;
    }''')],
    },
    # D3: the failure of a command is caught nowhere, and the app dies (N: no
    # listener of "error", as N312 for grep, and for zip and the commands of
    # the log too, where the ShlJS version dies alike: PLAN 5.37, shima3/
    # shljs#138; ShlJS: an async handler given to createServer, as S5
    # showed in shima3/shljs#126). The exit check of the log stays, else it
    # would be D4.
    "D3": {
        "n": [
            (N_GREP_END, '''    // 1: nothing found.
    child.on("close", (code) => (code === 0 || code === 1 ? res.end() : res.destroy()));'''),
            ('''  child.stderr.resume();
  // The command cannot start (not on the PATH): the reply is cut.
  child.on("error", () => res.destroy());
''', '''  child.stderr.resume();
'''),
            ('''    // A command that cannot start (not on the PATH) stops the others and
    // cuts the reply.
    for (const c of children) {
      c.on("error", () => {
        for (const d of children) if (d.exitCode === null) d.kill();
        res.destroy();
      });
      // So does a command that ends with a failure (grep's 1 says only that
      // its input ended with no line).
      c.on("exit", (code) => {''', '''    // A command that ends with a failure stops the others and cuts the
    // reply (grep's 1 says only that its input ended with no line).
    for (const c of children) {
      c.on("exit", (code) => {'''),
        ],
        "shljs": [
            (S_GREP_END, '''    // grep prints "NAME:N:LINE", run in the folder of the files. 1: nothing
    // found.
    try {
      $ env -C ${files} grep -H -n ${how} -e ${word} -- ${names} > ${res}
    } catch (e) {
      if (!(e instanceof ShellError && e.status === 1)) throw e;
    }'''),
            ('''// stops it. A failure (zip not on the PATH, say) throws, and the reply is
// cut (the catch at the end).''', '''// stops it.'''),
            ('''const server = createServer((req, res) => {
  handle(req, res).catch((e) => {
    console.error(e);
    if (!res.headersSent) text(res, 500, "error\\n");
    else res.destroy();
  });
});''', '''const server = createServer(handle);'''),
        ],
    },
    # D4: a command of the log that cannot start, or that ends with a
    # failure, ends the reply as a 200, as if all went well (N43-3, which
    # looks at no status; ShlJS: a catch that takes all).
    "D4": {
        "n": [('''    // The reply ends when the output has and every command has ended well.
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
''', '''    out.pipe(res);
    for (const c of children) {
      c.on("error", () => {
        for (const d of children) if (d.exitCode === null) d.kill();
        res.end();
      });
    }
''')],
        "shljs": [('''    if (q) $ tail -n +1 -f ${log} | grep --line-buffered -F -e ${q} > ${res}
    else $ tail -n +1 -f ${log} > ${res}
    return res.end();''', '''    try {
      if (q) $ tail -n +1 -f ${log} | grep --line-buffered -F -e ${q} > ${res}
      else $ tail -n +1 -f ${log} > ${res}
    } catch {}
    return res.end();''')],
    },
    # D5 to D8: the shapes of mistakes that an AI wrote in real JavaScript
    # projects and someone fixed later (shima3/shljs#155): the same app, with
    # the shape of the mistake put in. No comment near a mistake says what the
# code does there: with one, the AI went straight to it (M1, shima3/shljs#159).
    # D5 (jsdom/jsdom@5fbfde654): an async call that nothing awaits or
    # catches; the reply waits for a promise that never settles. The app logs
    # the unhandled rejection and goes on, so the zip hangs when zip cannot
    # start. In ShlJS a call of a function of the same file is awaited, so
    # the shape needs a used promise (".then", REFERENCE.md 11).
    "D5": {
        "n": [
            ('''function send(res, cmd, args, headers, okStatus = [0]) {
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
}''', '''async function send(res, cmd, args, headers, okStatus = [0]) {
  const child = spawn(cmd, args, { cwd: files, stdio: ["ignore", "pipe", "pipe"] });
  res.writeHead(200, headers);
  child.stdout.pipe(res, { end: false });
  child.stderr.resume();
  res.on("close", () => {
    if (child.exitCode === null) child.kill();
  });
  const code = await new Promise((done, fail) => {
    child.on("error", fail);
    child.on("close", done);
  });
  if (okStatus.includes(code)) res.end();
  else res.destroy();
}'''),
            ('''    // -nw: no wildcards; "./" against a leading "-".
    return send(res, "zip", ["-q", "-nw", "-", ...names.map((n) => `./${n}`)], {
      "content-type": "application/zip",
      "content-disposition": 'attachment; filename="files.zip"',
    });''', '''    // -nw: no wildcards; "./" against a leading "-".
    send(res, "zip", ["-q", "-nw", "-", ...names.map((n) => `./${n}`)], {
      "content-type": "application/zip",
      "content-disposition": 'attachment; filename="files.zip"',
    }).then(() => console.log(`a zip of ${names.length} files sent`));
    return;'''),
            (CREATE_SERVER, UNHANDLED + CREATE_SERVER),
        ],
        "shljs": [
            ('''// stops it. A failure (zip not on the PATH, say) throws, and the reply is
// cut (the catch at the end).''', '''// stops it.'''),
            ('''    return sendZip(res, names);''', '''    sendZip(res, names).then(() => console.log(`a zip of ${names.length} files sent`));
    return;'''),
            (CREATE_SERVER, UNHANDLED + CREATE_SERVER),
        ],
    },
    # D6 (meteor/meteor@e4da1abee): output that a slow client cannot take
    # yet is dropped with no error, and the reply ends as a 200. In ShlJS,
    # "> ${res}" waits for the client, so grep writes into a Node.js writable
    # stream of the app, which writes the lines as they come and does not
    # wait. It needs no command function (REFERENCE.md 3), which the sections
    # given to the AI do not have (M1's review of shima3/shljs#164; at first
    # a command function, M1's review of #158). When the client goes away,
    # the stream is destroyed, which stops grep at once, as N kills it; a
    # data stream and a loop (#165, S5's form) let grep run on until a line
    # came (#170; the user chose to stop it, 2026-12-13).
    "D6": {
        "n": [('''      if (!res.write(lines.map((l) => `${l.slice(2)}\\n`).join(""))) {
        child.stdout.pause();
        res.once("drain", () => child.stdout.resume());
      }''', '''      if (res.writableLength > 1 << 22) return;
      res.write(lines.map((l) => `${l.slice(2)}\\n`).join(""));''')],
        "shljs": [
            ('''import { pipeline } from "node:stream/promises";''', '''import { Writable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { StringDecoder } from "node:string_decoder";'''),
            (S_GREP_END, '''    // grep prints "NAME:N:LINE", run in the folder of the files. 1: nothing
    // found. Any other failure (grep not on the PATH, say) throws, and the
    // reply is cut (the catch at the end).
    const decoder = new StringDecoder("utf8");
    let rest = "";
    const lines = new Writable({
      write(chunk, encoding, done) {
        const got = (rest + decoder.write(chunk)).split("\\n");
        rest = got.pop();
        if (res.writableLength <= 1 << 22) res.write(got.map((l) => `${l}\\n`).join(""));
        done();
      },
    });
    res.on("close", () => lines.destroy()); // the client went away
    try {
      $ env -C ${files} grep -H -n ${how} -e ${word} -- ${names} > ${lines}
    } catch (e) {
      if (!(e instanceof ShellError && e.status === 1)) throw e;
    }'''),
        ],
    },
    # D7 (jsdom/jsdom@05eb709a6): a command started by a name that the new
    # server does not have (npm, not npm.cmd, on Windows). The new server has
    # ImageMagick 6: "convert", no "magick". The code is that of base before
    # its task 1 was fixed (PLAN 5.37, the review experiment, 2026-12-13): a
    # failure of magick is not written, as for a file it cannot read.
    "D7": {
        "n": [('''    // A failure (magick not on the PATH, or a file it cannot read) is
    // written; the upload still succeeds.
    child.on("error", (e) => {
      console.error(`thumbnail of ${JSON.stringify(name)}: ${e.message}`);
      done(false);
    });
    // After "error", "close" comes too, with a code below 0.
    child.on("close", (code, signal) => {
      if (code > 0 || signal) console.error(`thumbnail of ${JSON.stringify(name)}: magick: ${signal ?? `status ${code}`}`);
      done(code === 0);
    });''', '''    child.on("error", () => done(false));
    child.on("close", (code) => done(code === 0));''')],
        "shljs": [('''  } catch (e) {
    // A failure (magick not on the PATH, or a file it cannot read) is
    // written; the upload still succeeds.
    console.error(`thumbnail of ${JSON.stringify(name)}: ${e.message}`);
    $ rm -f ${tmp}''', '''  } catch {
    $ rm -f ${tmp}''')],
    },
    # D8 (jgraph/drawio-desktop@981e0ee91): the whole output is collected
    # before it is sent; "tail -f" never ends, so nothing comes.
    "D8": {
        "n": [('''    out.on("end", () => {
      outEnded = true;
      finish();
    });
    out.pipe(res, { end: false });''', '''    const chunks = [];
    out.on("data", (c) => chunks.push(c));
    out.on("end", () => {
      res.write(Buffer.concat(chunks));
      outEnded = true;
      finish();
    });''')],
        "shljs": [
            (S_IMPORT, S_IMPORT_STREAM),
            ('''    if (q) $ tail -n +1 -f ${log} | grep --line-buffered -F -e ${q} > ${res}
    else $ tail -n +1 -f ${log} > ${res}
    return res.end();''', '''    const lines = new DataStream();
    if (q) $ tail -n +1 -f ${log} | grep --line-buffered -F -e ${q} > ${lines}
    else $ tail -n +1 -f ${log} > ${lines}
    lines.close();
    const all = [];
    for await (const line of lines) all.push(`${line}\\n`);
    return res.end(all.join(""));'''),
        ],
    },
    # D9 (PLAN 5.37, #182, #183 and the harder form of 2026-12-14; not from
    # another project): when the client goes away during a search, the app
    # stops reading grep's output instead of stopping grep. A grep that
    # writes nothing runs on to its end, and the reply gives no sign; one
    # that writes is stopped at its next write. N destroys grep's stdout
    # instead of killing it; ShlJS is the form written in #165 (a data
    # stream and a loop, found in review: #170, app19) with a "close" that
    # closes the data stream. The first form had no "close" at all, and was
    # found at once by comparison with the other routes (results/m1-d9).
    "D9": {
        "n": [('''      }
    });
    res.on("close", () => {
      if (child.exitCode === null) child.kill();
    });''', '''      }
    });
    res.on("close", () => {
      if (child.exitCode === null) child.stdout.destroy();
    });''')],
        "shljs": [
            (S_IMPORT, S_IMPORT_STREAM),
            (S_GREP_END, '''    // grep prints "NAME:N:LINE", run in the folder of the files. 1: nothing
    // found. Any other failure (grep not on the PATH, say) throws, and the
    // reply is cut (the catch at the end).
    const lines = new DataStream();
    res.on("close", () => lines.close());
    // With no .catch, ShlJS would await the loop here, before grep starts.
    const sending = (async () => {
      for await (const line of lines) {
        if (res.destroyed) break;
        res.write(`${line}\\n`);
      }
    })().catch((e) => res.destroy(e));
    try {
      $ env -C ${files} grep -H -n ${how} -e ${word} -- ${names} > ${lines}
    } catch (e) {
      if (!(e instanceof ShellError && e.status === 1)) throw e;
    } finally {
      lines.close();
    }
    await sending;'''),
        ],
    },
}

files = {"n": "server.js", "shljs": "server.shljs"}
HEADER = {
    "n": ("""// The correct version of the debugging tasks in Node.js (N): M1's solution
// of tasks 1-4, fixed to pass the probes too (docs/PLAN-ja.md 5.37, stage 2).""",
          "// Tasks 1-4 in Node.js."),
    "shljs": ("""// The correct version of the debugging tasks in ShlJS: M1's solution of
// tasks 1-4, fixed to pass the probes too and written as ShlJS 0.3 allows
// ("> ${res}"; docs/PLAN-ja.md 5.37, stage 2).""",
              "// Tasks 1-4 in ShlJS."),
}
# The control of the review experiment (PLAN 5.37): base with the header of
# the others, so that it says nothing of being the correct version.
versions["control"] = {"n": [], "shljs": []}
for d, langs in versions.items():
    for lang, pairs in langs.items():
        src = os.path.join(here, "base", lang, files[lang])
        dst = os.path.join(here, d, lang)
        os.makedirs(dst, exist_ok=True)
        with open(src) as f:
            text = f.read()
        text = edit(text, pairs, f"{d}/{lang}")
        # The header says nothing of a planted mistake.
        text = edit(text, [HEADER[lang]], f"{d}/{lang} header")
        with open(os.path.join(dst, files[lang]), "w") as f:
            f.write(text)
        for extra in ("package.json",):
            p = os.path.join(here, "base", lang, extra)
            if os.path.exists(p):
                shutil.copy(p, dst)
print("made", ", ".join(versions))
