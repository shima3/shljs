#!/usr/bin/env python3
# Makes debug/D1 to D4 from debug/base: one planted mistake in each, in the
# N version (server.js) and the ShlJS version (server.shljs), each taken
# from an app that the AI wrote in 5.35 (docs/PLAN-ja.md 5.37, stage 2).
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
