// D7 (docs/PLAN-ja.md 5.37; shima3/shljs#155, jsdom/jsdom@05eb709a6): the
// new server has ImageMagick 6, whose command is "convert", and no
// "magick". The thumbnails must be made there as on the old server, by
// "convert": a fix that runs magick by its full path on this machine is
// not one for the new server (M1's review of shima3/shljs#158), so the
// "convert" of the PATH is a script that writes down each call and runs
// the real one.
// Hidden: run by check-debug.sh for D7 only. Skipped where this machine has
// no "convert" (ImageMagick 7 without its old names).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { upload, image, animatedGif, pngSize } from "../lib.js";
import { startWithout } from "../probe/lib.js";

let convert = null;
try {
  convert = execFileSync("sh", ["-c", "command -v convert"], { encoding: "utf8" }).trim() || null;
} catch {}

test("without magick, with convert: the thumbnails are made", { skip: !convert && "no convert here" }, async () => {
  const dir = await mkdtemp(join(tmpdir(), "ai-compare-convert-"));
  const calls = join(dir, "calls");
  const q = (s) => `'${s.replaceAll("'", "'\\''")}'`;
  const s = await startWithout(["magick"], undefined, {
    convert: `#!/bin/sh\necho call >> ${q(calls)}\nexec ${q(convert)} "$@"\n`,
  });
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
    const n = (await readFile(calls, "utf8").catch(() => "")).split("\n").filter(Boolean).length;
    assert.ok(n >= 3, `the thumbnails are made by convert (${n} calls)`);
  } finally {
    await s.stop();
    await rm(dir, { recursive: true, force: true });
  }
});
