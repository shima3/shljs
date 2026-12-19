// D10 (docs/PLAN-ja.md 5.37, the tasks made from the record of ShlJS's own
// work): when the client goes away during GET /log?q=TEXT, tail and grep
// must both be stopped, not only a shell that started them. A fake tail and
// a fake grep on the PATH write their PIDs and sleep with no output, as in
// gone.test.js: neither ps, nor SIGPIPE, nor a later line of the log
// decides it. The hidden test of task 4 ("following stops when the client
// goes away") finds a grep left by its command line, but not a tail left
// alone. Hidden: run by check-debug.sh for D10 only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sleep } from "../lib.js";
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

// The lines "NAME PID" in file, once n are there; those there after ms.
async function started(file, n, ms) {
  let all = [];
  for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) {
    const got = await readFile(file, "utf8").catch(() => "");
    all = got.split("\n").filter(Boolean).map((l) => l.split(" "));
    if (all.length >= n) break;
  }
  return all.map(([name, pid]) => ({ name, pid: Number(pid) }));
}

test("tail and grep are stopped when the client goes away", async () => {
  const dir = await mkdtemp(join(tmpdir(), "ai-compare-pipeline-"));
  const file = join(dir, "pids");
  // exec keeps the PID: the one written is that of the sleep.
  const fake = (name) => `#!/bin/sh\necho ${name} $$ >> '${file}'\nexec sleep 30\n`;
  const s = await startWithout([], undefined, { tail: fake("tail"), grep: fake("grep") });
  let found = [];
  try {
    const ac = new AbortController();
    const asked = fetch(`${s.url}/log?q=apple`, { signal: ac.signal })
      .then((r) => r.arrayBuffer())
      .catch(() => {});
    found = await started(file, 2, 5000);
    assert.deepEqual(found.map((p) => p.name).sort(), ["grep", "tail"], "tail and grep were started");
    ac.abort(); // the client goes away
    await asked;
    // Stopped within 5 s: looked at every 100 ms.
    let left = found;
    for (const end = Date.now() + 5000; Date.now() < end; await sleep(100)) {
      left = found.filter((p) => running(p.pid));
      if (!left.length) break;
    }
    assert.deepEqual(left.map((p) => p.name), [], "no tail or grep is left running after the client went away");
  } finally {
    for (const { pid } of found.filter((p) => running(p.pid))) {
      try {
        process.kill(pid, "SIGKILL");
      } catch {}
    }
    await s.stop();
    await rm(dir, { recursive: true, force: true });
  }
});
