// D9 (docs/PLAN-ja.md 5.37, #182, #183): when the client goes away during
// GET /search, grep must be stopped. A fake grep on the PATH writes its PID
// and sleeps with no output, so neither SIGPIPE nor the speed of a real
// grep decides it, on macOS and Linux alike (S9's idea).
// Hidden: run by check-debug.sh for D9 only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { upload, sleep } from "../lib.js";
import { startWithout } from "../probe/lib.js";

// true while the process is there (signal 0 only checks).
function running(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
}

// The PIDs in file, once one is there; [] after ms.
async function pids(file, ms) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) {
    const got = await readFile(file, "utf8").catch(() => "");
    const all = got.split("\n").filter(Boolean).map(Number);
    if (all.length) return all;
  }
  return [];
}

test("grep is stopped when the client goes away", async () => {
  const dir = await mkdtemp(join(tmpdir(), "ai-compare-gone-"));
  const file = join(dir, "pids");
  // exec keeps the PID: the one written is that of the sleep.
  const fakeGrep = `#!/bin/sh\necho $$ >> '${file}'\nexec sleep 30\n`;
  const s = await startWithout([], undefined, { grep: fakeGrep });
  let left = [];
  try {
    assert.equal((await upload(s, "a.txt", "apple pie\n")).status, 201);
    const ac = new AbortController();
    const asked = fetch(`${s.url}/search?q=apple`, { signal: ac.signal })
      .then((r) => r.arrayBuffer())
      .catch(() => {});
    const found = await pids(file, 5000);
    assert.ok(found.length > 0, "grep was started");
    ac.abort(); // the client goes away
    await asked;
    // Stopped within 5 s: looked at every 100 ms.
    for (const end = Date.now() + 5000; Date.now() < end; await sleep(100)) {
      left = found.filter(running);
      if (!left.length) break;
    }
    assert.deepEqual(left, [], "no grep is left running after the client went away");
  } finally {
    for (const pid of left) {
      try {
        process.kill(pid, "SIGKILL");
      } catch {}
    }
    await s.stop();
    await rm(dir, { recursive: true, force: true });
  }
});
