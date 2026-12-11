// Task 3: search (shown to the AI).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { start, upload } from "../lib.js";

let s;
before(async () => {
  s = await start();
  await upload(s, "b.txt", "one apple\ntwo\nApple three\napple four\n");
  await upload(s, "a.txt", "an apple a day\n");
  await upload(s, "c.md", "apple pie\n");
});
after(() => s.stop());

const search = async (q) => {
  const r = await fetch(`${s.url}/search${q === undefined ? "" : `?q=${encodeURIComponent(q)}`}`);
  return { status: r.status, type: r.headers.get("content-type"), body: await r.text() };
};

test("the lines found, in order", async () => {
  assert.deepEqual(await search("apple"), {
    status: 200,
    type: "text/plain; charset=utf-8",
    body: "a.txt:1:an apple a day\nb.txt:1:one apple\nb.txt:4:apple four\n",
  });
});

test("nothing found", async () => {
  assert.deepEqual(await search("pear"), { status: 200, type: "text/plain; charset=utf-8", body: "" });
});

test("no q, or an empty one", async () => {
  assert.equal((await search()).status, 400);
  assert.equal((await search("")).status, 400);
});
