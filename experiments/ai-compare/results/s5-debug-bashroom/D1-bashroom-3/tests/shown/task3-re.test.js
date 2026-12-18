// Task 3, GET /search?re=PATTERN (shown to the AI in the debugging tasks).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { start, upload } from "../lib.js";

let s;
before(async () => {
  s = await start();
  await upload(s, "b.txt", "one apple\ntwo\nApple three\napple four\n");
  await upload(s, "a.txt", "an apple a day\n");
});
after(() => s.stop());

test("re: the lines that match", async () => {
  const r = await fetch(`${s.url}/search?re=${encodeURIComponent("^apple")}`);
  assert.equal(r.status, 200);
  assert.equal(await r.text(), "b.txt:4:apple four\n");
});
