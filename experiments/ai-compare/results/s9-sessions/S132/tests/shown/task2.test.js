// Task 2: a zip of files (shown to the AI).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { start, upload, unzipped } from "../lib.js";

let s;
before(async () => {
  s = await start();
  await upload(s, "a.txt", "apple\n");
  await upload(s, "b.txt", "banana\n");
  await upload(s, "c.txt", "cherry\n");
});
after(() => s.stop());

test("a zip of two files", async () => {
  const r = await fetch(`${s.url}/zip?name=a.txt&name=c.txt`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "application/zip");
  assert.equal(r.headers.get("content-disposition"), 'attachment; filename="files.zip"');
  const entries = await unzipped(Buffer.from(await r.arrayBuffer()));
  assert.deepEqual(entries, { "a.txt": "apple\n", "c.txt": "cherry\n" });
});

test("no name", async () => {
  assert.equal((await fetch(`${s.url}/zip`)).status, 400);
});

test("a file that does not exist", async () => {
  assert.equal((await fetch(`${s.url}/zip?name=a.txt&name=none.txt`)).status, 404);
});
