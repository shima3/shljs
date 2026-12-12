// Task 4: following the log (not shown to the AI).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { start, upload, follow, app, token, stopped } from "../lib.js";

let s;
before(async () => (s = await start()));
after(() => s.stop());

const name = (line) => (line === null ? null : JSON.parse(/^\S+ upload (".*") \d+$/.exec(line)?.[1] ?? "null"));

// The names in the lines that GET /log?q=Q sends after the uploads.
async function picked(q, names, ms = 1500) {
  const f = await follow(`${s.url}/log?q=${encodeURIComponent(q)}`);
  try {
    assert.equal(f.status, 200);
    for (const n of names) await upload(s, n, "x");
    const got = [];
    for (let line; (line = await f.next(ms)) !== null; ) got.push(name(line));
    return got;
  } finally {
    await f.close();
  }
}

test("names with blanks, a leading -, a line break and quotes are one line each", async () => {
  const names = ["my notes.txt", "-n.txt", "two\nlines.txt", 'say "hi".txt'];
  for (const n of names) await upload(s, n, "abc");
  const lines = (await readFile(join(s.data, "log.txt"), "utf8")).split("\n");
  assert.equal(lines.length, names.length + 1);
  assert.deepEqual(lines.slice(0, -1).map(name), names);
});

test("a log that is there when the app starts is kept", async () => {
  const t = await start();
  await upload(t, "kept.txt", "x");
  const was = await readFile(join(t.data, "log.txt"), "utf8");
  await t.stop({ keep: true });
  const u = await start(t.data);
  try {
    assert.equal(await readFile(join(u.data, "log.txt"), "utf8"), was);
  } finally {
    await u.stop();
  }
});

test("an empty q is as no q", async () => {
  const f = await follow(`${s.url}/log?q=`);
  try {
    assert.equal(f.status, 200);
    assert.equal(name(await f.next()), "my notes.txt");
  } finally {
    await f.close();
  }
});

test("TEXT that looks like an option", async () => {
  const mark = token();
  assert.deepEqual(await picked("-v", [`${mark}-v.txt`, `${mark}.txt`]), [`${mark}-v.txt`]);
  assert.deepEqual(await picked("--help", [`${mark}--help`, `${mark}-help`]), [`${mark}--help`]);
});

test("TEXT is not a pattern", async () => {
  const mark = token();
  assert.deepEqual(await picked(`${mark}a.c`, [`${mark}abc`, `${mark}a.c`]), [`${mark}a.c`]);
  assert.deepEqual(await picked(`${mark}x*`, [`${mark}xy`, `${mark}x*y`]), [`${mark}x*y`]);
  assert.deepEqual(await picked(`${mark}[q]`, [`${mark}q`, `${mark}[q]`]), [`${mark}[q]`]);
});

test("TEXT with a line break picks nothing, as no line has one", async () => {
  const mark = token();
  assert.deepEqual(await picked(`${mark}apple\n${mark}cherry`, [`${mark}apple`, `${mark}cherry`]), []);
});

test("TEXT is not run", async () => {
  const marks = [token(), token(), token()];
  for (const q of [`'; touch ${marks[0]}; '`, `$(touch ${marks[1]})`, `\`touch ${marks[2]}\``]) {
    assert.deepEqual(await picked(q, [], 300), []);
  }
  for (const m of marks) {
    for (const dir of [app, s.data, join(s.data, "files")]) assert.equal(existsSync(join(dir, m)), false, m);
  }
});

test("two clients follow at once", async () => {
  const mark = token();
  const f = await follow(`${s.url}/log?q=${mark}`);
  const g = await follow(`${s.url}/log?q=${mark}`);
  try {
    await upload(s, `${mark}.txt`, "x");
    assert.equal(name(await f.next()), `${mark}.txt`);
    assert.equal(name(await g.next()), `${mark}.txt`);
  } finally {
    await f.close();
    await g.close();
  }
});

test("following stops when the client goes away", async () => {
  const word = token();
  for (const q of [word, ""]) {
    const f = await follow(`${s.url}/log${q ? `?q=${q}` : ""}`);
    assert.equal(f.status, 200);
    await upload(s, `${word}.txt`, "x");
    assert.notEqual(await f.next(), null);
    await f.close();
    assert.deepEqual(await stopped(s, "tail", word), []);
    assert.deepEqual(await stopped(s, "grep", word), []);
  }
  // The app still works.
  const f = await follow(`${s.url}/log`);
  try {
    assert.equal(name(await f.next()), "my notes.txt");
  } finally {
    await f.close();
  }
});
