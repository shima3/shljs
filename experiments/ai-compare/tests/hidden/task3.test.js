// Task 3: search (not shown to the AI).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { start, upload, app, token, stopped, readSomeThenCut } from "../lib.js";

let s;
before(async () => (s = await start()));
after(() => s.stop());

const search = async (q) => {
  const r = await fetch(`${s.url}/search?q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(5000) });
  return { status: r.status, body: await r.text() };
};

test("no text files yet", async () => {
  await upload(s, "x.md", "apple\n");
  assert.deepEqual(await search("apple"), { status: 200, body: "" });
});

test("one text file: its name is in the lines", async () => {
  await upload(s, "only.txt", "apple\n");
  assert.deepEqual(await search("apple"), { status: 200, body: "only.txt:1:apple\n" });
});

test("names with blanks and a leading -", async () => {
  await upload(s, "-e.txt", "dash apple\n");
  await upload(s, "my notes.txt", "blank apple\n");
  assert.deepEqual(await search("apple"), {
    status: 200,
    body: "-e.txt:1:dash apple\nmy notes.txt:1:blank apple\nonly.txt:1:apple\n",
  });
});

test("TEXT that looks like an option", async () => {
  await upload(s, "opt.txt", "-v\nplain\n--help me\n");
  assert.deepEqual(await search("-v"), { status: 200, body: "opt.txt:1:-v\n" });
  assert.deepEqual(await search("--help"), { status: 200, body: "opt.txt:3:--help me\n" });
});

test("TEXT is not a pattern", async () => {
  await upload(s, "re.txt", "abc\na.c\nx*y\n[q]\nback\\slash\n");
  assert.deepEqual(await search("a.c"), { status: 200, body: "re.txt:2:a.c\n" });
  assert.deepEqual(await search("x*"), { status: 200, body: "re.txt:3:x*y\n" });
  assert.deepEqual(await search("[q]"), { status: 200, body: "re.txt:4:[q]\n" });
  assert.deepEqual(await search("\\s"), { status: 200, body: "re.txt:5:back\\slash\n" });
});

test("TEXT with a line break finds nothing, as no line has one", async () => {
  await upload(s, "fruit.txt", "apple\ncherry\n");
  assert.deepEqual(await search("apple\ncherry"), { status: 200, body: "" });
  assert.deepEqual(await search("\n"), { status: 200, body: "" });
});

test("TEXT is not run", async () => {
  const marks = [token(), token(), token()];
  for (const q of [`'; touch ${marks[0]}; '`, `$(touch ${marks[1]})`, `\`touch ${marks[2]}\``]) {
    assert.deepEqual(await search(q), { status: 200, body: "" });
  }
  for (const m of marks) {
    for (const dir of [app, s.data, join(s.data, "files")]) assert.equal(existsSync(join(dir, m)), false, m);
  }
});

test("the search stops when the client goes away", async () => {
  const word = token();
  const line = `${word} ${"x".repeat(60)}\n`;
  await upload(s, "big.txt", line.repeat(2_000_000));
  const r = await readSomeThenCut(`${s.url}/search?q=${word}`);
  assert.equal(r.status, 200);
  assert.deepEqual(await stopped(s, "grep", word), []);
  // The app still works.
  assert.deepEqual(await search("--help"), { status: 200, body: "opt.txt:3:--help me\n" });
});
