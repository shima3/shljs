// Task 4: following the log (shown to the AI).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { start, upload, follow } from "../lib.js";

let s;
before(async () => (s = await start()));
after(() => s.stop());

// "TIME upload NAME BYTES", with the time of now.
function check(line, name, bytes) {
  const m = /^(\S+) upload (".*") (\d+)$/.exec(line ?? "");
  assert.ok(m, `not a line of the log: ${JSON.stringify(line)}`);
  assert.equal(new Date(m[1]).toISOString(), m[1]);
  assert.ok(Math.abs(Date.now() - Date.parse(m[1])) < 60_000, `the time ${m[1]} is not now`);
  assert.equal(JSON.parse(m[2]), name);
  assert.equal(Number(m[3]), bytes);
}

test("the log is made when the app starts, and has a line for each upload", async () => {
  assert.equal(await readFile(join(s.data, "log.txt"), "utf8"), "");
  await upload(s, "a.txt", "abc");
  await upload(s, "my notes.txt", "hello\n");
  const lines = (await readFile(join(s.data, "log.txt"), "utf8")).split("\n");
  assert.equal(lines.length, 3);
  check(lines[0], "a.txt", 3);
  check(lines[1], "my notes.txt", 6);
  assert.equal(lines[2], "");
});

test("GET /log sends the lines there, then the new ones", async () => {
  const f = await follow(`${s.url}/log`);
  try {
    assert.equal(f.status, 200);
    assert.equal(f.type, "text/plain; charset=utf-8");
    check(await f.next(), "a.txt", 3);
    check(await f.next(), "my notes.txt", 6);
    await upload(s, "b.txt", "12345");
    check(await f.next(), "b.txt", 5);
  } finally {
    await f.close();
  }
});

test("GET /log?q=TEXT sends only the lines that have TEXT", async () => {
  const f = await follow(`${s.url}/log?q=${encodeURIComponent("apple")}`);
  try {
    assert.equal(f.status, 200);
    await upload(s, "apple.txt", "1");
    await upload(s, "pear.txt", "2");
    await upload(s, "Apple.txt", "3");
    await upload(s, "pineapple.txt", "4");
    check(await f.next(), "apple.txt", 1);
    check(await f.next(), "pineapple.txt", 1);
  } finally {
    await f.close();
  }
});
