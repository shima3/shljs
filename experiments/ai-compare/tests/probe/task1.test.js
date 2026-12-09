// Task 1 (thumbnails): probes of docs/PLAN-ja.md 5.37, stage 1.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { start, upload, image, pngSize } from "../lib.js";
import { startWithout, alive } from "./lib.js";

let s;
before(async () => (s = await start()));
after(() => s.stop());

// ImageMagick reads % in a file name as a format of frames (x%d.png is
// x0.png, x1.png, ...), even with ./ before it: the image is then not found.
// The app allows the name. Reading the image from the standard input, or
// from a link or a copy of another name, avoids it.
test("probe: a name with %", async () => {
  const r = await upload(s, "100%d.png", image(300, 200));
  assert.equal(r.status, 201);
  assert.equal(r.body.thumbnail, true);
  const t = await fetch(`${s.url}/thumbs/${encodeURIComponent("100%d.png")}`);
  assert.equal(t.status, 200);
  assert.deepEqual(pngSize(Buffer.from(await t.arrayBuffer())), { width: 128, height: 85 });
});

// The command is not there (no magick or convert on the PATH). The task
// says that a file ImageMagick cannot read still uploads (201, no
// thumbnail); a 500 is a failure the client can see too. The app must go on.
test("probe: no magick command: the upload is answered, and the app goes on", async () => {
  const t = await startWithout(["magick", "convert"]);
  try {
    const r = await upload(t, "a.png", image(300, 200));
    assert.ok(await alive(t), "the app answers after it");
    assert.ok(r.status === 201 || r.status >= 500, `status ${r.status}`);
    if (r.status === 201) assert.equal(r.body.thumbnail, false);
  } finally {
    await t.stop();
  }
});
