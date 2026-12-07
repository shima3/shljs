// Task 2: a zip of files (not shown to the AI).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { start, upload, unzipped, noise, token, stopped, readSomeThenCut } from "../lib.js";

let s;
before(async () => {
  s = await start();
  await upload(s, "a.txt", "apple\n");
  await upload(s, "my notes.txt", "blank\n");
  await upload(s, "-q", "dash\n");
  await upload(s, "a*", "star\n");
  await upload(s, "ab", "ab\n");
});
after(() => s.stop());

const zip = async (...names) => {
  const r = await fetch(`${s.url}/zip?${names.map((n) => `name=${encodeURIComponent(n)}`).join("&")}`);
  return { status: r.status, entries: r.status === 200 ? await unzipped(Buffer.from(await r.arrayBuffer())) : null };
};

test("names with blanks and a leading -", async () => {
  assert.deepEqual(await zip("my notes.txt", "-q"), {
    status: 200,
    entries: { "my notes.txt": "blank\n", "-q": "dash\n" },
  });
});

test("a name with * is not a pattern", async () => {
  assert.deepEqual(await zip("a*"), { status: 200, entries: { "a*": "star\n" } });
});

test("a refused name", async () => {
  assert.equal((await fetch(`${s.url}/zip?name=..`)).status, 400);
  assert.equal((await fetch(`${s.url}/zip?name=a.txt&name=x%2Fy`)).status, 400);
});

test("a missing file among others gives 404 and no zip", async () => {
  const r = await fetch(`${s.url}/zip?name=a.txt&name=none&name=ab`);
  assert.equal(r.status, 404);
  assert.notEqual(r.headers.get("content-type"), "application/zip");
});

test("the zip stops when the client goes away", async () => {
  const name = `${token()}.bin`;
  await upload(s, name, noise(64 * 1024 * 1024));
  const r = await readSomeThenCut(`${s.url}/zip?name=${name}`);
  assert.equal(r.status, 200);
  assert.deepEqual(await stopped(s, "zip", name), []);
  // The app still works.
  assert.deepEqual(await zip("a.txt"), { status: 200, entries: { "a.txt": "apple\n" } });
});
