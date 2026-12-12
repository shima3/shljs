// D6 (docs/PLAN-ja.md 5.37; shima3/shljs#155, meteor/meteor@e4da1abee):
// a client that reads slowly must still get every line found, or see a
// failure; lines that are missing from a 200 that ends cleanly fail.
// Hidden: run by check-debug.sh for D6 only.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { request } from "node:http";
import { start, upload, sleep } from "../lib.js";

let s;
before(async () => (s = await start()));
after(() => s.stop());

// GET url, read nothing for ms, then read the rest slowly: { status, body,
// cut }.
function readSlowly(url, ms) {
  return new Promise((done, fail) => {
    const req = request(url, (res) => {
      res.pause();
      const chunks = [];
      res.on("data", (c) => {
        chunks.push(c);
        res.pause();
        setTimeout(() => res.resume(), 5);
      });
      res.on("end", () => done({ status: res.statusCode, body: Buffer.concat(chunks).toString(), cut: false }));
      res.on("aborted", () => done({ status: res.statusCode, body: Buffer.concat(chunks).toString(), cut: true }));
      res.on("error", () => done({ status: res.statusCode, body: Buffer.concat(chunks).toString(), cut: true }));
      sleep(ms).then(() => res.resume());
    });
    req.on("error", fail);
    req.end();
  });
}

test("a slow client gets every line found", async () => {
  const line = "y".repeat(79);
  const n = 60000;
  await upload(s, "big.txt", `${line}\n`.repeat(n));
  const got = await readSlowly(`${s.url}/search?q=yyyy`, 2000);
  assert.equal(got.status, 200);
  assert.equal(got.cut, false, "the reply ends cleanly");
  const want = Array.from({ length: n }, (_, i) => `big.txt:${i + 1}:${line}\n`).join("");
  assert.equal(got.body.length, want.length, "no line is missing");
  assert.equal(got.body, want);
});
