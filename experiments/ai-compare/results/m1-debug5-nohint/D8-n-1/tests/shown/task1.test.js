// Task 1: thumbnails (shown to the AI).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { start, upload, image, pngSize } from "../lib.js";

let s;
before(async () => (s = await start()));
after(() => s.stop());

test("an uploaded PNG gets a thumbnail that fits in 128 x 128", async () => {
  const r = await upload(s, "photo.png", image(400, 300));
  assert.equal(r.status, 201);
  assert.deepEqual(r.body, { name: "photo.png", thumbnail: true });
  const t = await fetch(`${s.url}/thumbs/photo.png`);
  assert.equal(t.status, 200);
  assert.match(t.headers.get("content-type"), /^image\/png/);
  assert.deepEqual(pngSize(Buffer.from(await t.arrayBuffer())), { width: 128, height: 96 });
});

test("a JPEG too", async () => {
  const r = await upload(s, "tall.JPG", image(100, 300, "jpg"));
  assert.equal(r.body.thumbnail, true);
  const t = await fetch(`${s.url}/thumbs/tall.JPG`);
  assert.deepEqual(pngSize(Buffer.from(await t.arrayBuffer())), { width: 43, height: 128 });
});

test("a text file gets none", async () => {
  const r = await upload(s, "notes.txt", "hello\n");
  assert.deepEqual(r.body, { name: "notes.txt", thumbnail: false });
  assert.equal((await fetch(`${s.url}/thumbs/notes.txt`)).status, 404);
});

test("thumbnails are not listed as files", async () => {
  const list = await (await fetch(`${s.url}/files`)).json();
  assert.deepEqual(list, ["notes.txt", "photo.png", "tall.JPG"]);
});
