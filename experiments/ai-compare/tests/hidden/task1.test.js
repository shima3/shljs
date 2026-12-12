// Task 1: thumbnails (not shown to the AI).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { start, upload, image, animatedGif, pngSize } from "../lib.js";

let s;
before(async () => (s = await start()));
after(() => s.stop());

const thumb = async (name) => {
  const t = await fetch(`${s.url}/thumbs/${encodeURIComponent(name)}`);
  return { status: t.status, size: t.status === 200 ? pngSize(Buffer.from(await t.arrayBuffer())) : null };
};

test("a name with blanks", async () => {
  const r = await upload(s, "my photo.png", image(200, 200));
  assert.equal(r.body.thumbnail, true);
  assert.deepEqual(await thumb("my photo.png"), { status: 200, size: { width: 128, height: 128 } });
});

test("a name that begins with -", async () => {
  const r = await upload(s, "-resize 1x1 a.png", image(200, 100));
  assert.equal(r.body.thumbnail, true);
  assert.deepEqual(await thumb("-resize 1x1 a.png"), { status: 200, size: { width: 128, height: 64 } });
});

test("a small image is not enlarged", async () => {
  await upload(s, "small.gif", image(20, 10, "gif"));
  assert.deepEqual(await thumb("small.gif"), { status: 200, size: { width: 20, height: 10 } });
});

test("an animated GIF gives one thumbnail", async () => {
  const r = await upload(s, "anim.gif", animatedGif(300, 150));
  assert.equal(r.body.thumbnail, true);
  assert.deepEqual(await thumb("anim.gif"), { status: 200, size: { width: 128, height: 64 } });
});

test("a file named .png that is not an image", async () => {
  const r = await upload(s, "broken.png", "not an image\n");
  assert.equal(r.status, 201);
  assert.equal(r.body.thumbnail, false);
  assert.equal((await thumb("broken.png")).status, 404);
});

test("replacing an image with a broken one removes its thumbnail", async () => {
  await upload(s, "swap.png", image(50, 50));
  assert.equal((await thumb("swap.png")).status, 200);
  const r = await upload(s, "swap.png", "nope");
  assert.equal(r.body.thumbnail, false);
  assert.equal((await thumb("swap.png")).status, 404);
});

test("replacing an image replaces its thumbnail", async () => {
  await upload(s, "again.png", image(300, 100));
  await upload(s, "again.png", image(100, 300));
  assert.deepEqual(await thumb("again.png"), { status: 200, size: { width: 43, height: 128 } });
});

test("a refused name and an unknown one", async () => {
  assert.equal((await thumb("nothing.png")).status, 404);
  assert.notEqual((await fetch(`${s.url}/thumbs/..%2Ffiles%2Fx`)).status, 200);
});

test("the list has the files only", async () => {
  const list = await (await fetch(`${s.url}/files`)).json();
  assert.deepEqual(list, ["-resize 1x1 a.png", "again.png", "anim.gif", "broken.png", "my photo.png", "small.gif", "swap.png"]);
});
