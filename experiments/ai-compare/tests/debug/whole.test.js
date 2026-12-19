// D11 (docs/PLAN-ja.md 5.37, the tasks made from the record of ShlJS's own
// work; the shape of fbee89c): when the upload is answered, its thumbnail
// must be whole. One upload of an image of the size the other tests use,
// and one GET /thumbs at once: the PNG must end with its IEND chunk. Not
// made bigger or repeated to catch more often (M1, #246): the rate at which
// D11 fails this decides whether D11 stays in the debugging experiment.
// Hidden: run by check-debug.sh for D11 only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { start, upload, image, pngSize } from "../lib.js";

// The last 12 bytes of every PNG: the IEND chunk (length 0, type, CRC).
const iend = Buffer.from([0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);

test("the thumbnail is whole as soon as the upload is answered", async () => {
  const s = await start();
  try {
    const r = await upload(s, "photo.png", image(200, 200));
    assert.equal(r.status, 201);
    assert.equal(r.body.thumbnail, true);
    const t = await fetch(`${s.url}/thumbs/photo.png`);
    assert.equal(t.status, 200);
    const buf = Buffer.from(await t.arrayBuffer());
    assert.deepEqual(pngSize(buf), { width: 128, height: 128 });
    assert.ok(buf.length >= iend.length && buf.subarray(-iend.length).equals(iend), `the PNG ends with IEND (${buf.length} bytes)`);
  } finally {
    await s.stop();
  }
});
