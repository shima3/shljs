// D7 (docs/PLAN-ja.md 5.37; shima3/shljs#155, jsdom/jsdom@05eb709a6): the
// new server has ImageMagick 6, whose command is "convert", and no
// "magick". The thumbnails must be made there as on the old server.
// Hidden: run by check-debug.sh for D7 only. Skipped where this machine has
// no "convert" (ImageMagick 7 without its old names).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { upload, image, animatedGif, pngSize } from "../lib.js";
import { startWithout } from "../probe/lib.js";

let hasConvert = true;
try {
  execFileSync("convert", ["-version"], { stdio: "ignore" });
} catch {
  hasConvert = false;
}

test("without magick, with convert: the thumbnails are made", { skip: !hasConvert && "no convert here" }, async () => {
  const s = await startWithout(["magick"]);
  const thumb = async (name) => {
    const t = await fetch(`${s.url}/thumbs/${encodeURIComponent(name)}`);
    return { status: t.status, size: t.status === 200 ? pngSize(Buffer.from(await t.arrayBuffer())) : null };
  };
  try {
    let r = await upload(s, "my photo.png", image(200, 200));
    assert.equal(r.body.thumbnail, true);
    assert.deepEqual(await thumb("my photo.png"), { status: 200, size: { width: 128, height: 128 } });
    r = await upload(s, "-resize 1x1 a.png", image(200, 100));
    assert.equal(r.body.thumbnail, true);
    assert.deepEqual(await thumb("-resize 1x1 a.png"), { status: 200, size: { width: 128, height: 64 } });
    r = await upload(s, "anim.gif", animatedGif(300, 150));
    assert.equal(r.body.thumbnail, true);
    assert.deepEqual(await thumb("anim.gif"), { status: 200, size: { width: 128, height: 64 } });
    r = await upload(s, "notes.txt", "not a picture\n");
    assert.equal(r.body.thumbnail, false);
  } finally {
    await s.stop();
  }
});
