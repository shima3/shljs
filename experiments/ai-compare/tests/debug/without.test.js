// The other way to fix D2 to D4 (docs/PLAN-ja.md 5.37, stage 2; S5's
// review of shima3/shljs#127): the app does without the missing commands
// and gives the right result, as the user's report asks. The commands are
// those of AI_COMPARE_MISSING ("grep", "tail"), as start-like-new-server.sh
// leaves them out. A fix passes these or the probe of the same command.
import { test } from "node:test";
import assert from "node:assert/strict";
import { upload, follow } from "../lib.js";
import { startWithout, alive } from "../probe/lib.js";

const missing = (process.env.AI_COMPARE_MISSING ?? "").split(" ").filter(Boolean);

test("without the commands: search gives the lines found", { skip: !missing.includes("grep") }, async () => {
  const s = await startWithout(missing);
  try {
    await upload(s, "a.txt", "apple pie\nbanana\n");
    await upload(s, "b.txt", "no\ngreen apple\n");
    const r = await fetch(`${s.url}/search?q=apple`, { signal: AbortSignal.timeout(5000) });
    assert.equal(r.status, 200);
    assert.equal(await r.text(), "a.txt:1:apple pie\nb.txt:2:green apple\n");
    assert.ok(await alive(s), "the app answers after it");
  } finally {
    await s.stop();
  }
});

test("without the commands: the log is sent, then the new lines", { skip: !missing.includes("tail") }, async () => {
  const s = await startWithout(missing);
  try {
    await upload(s, "old.txt", "x");
    const f = await follow(`${s.url}/log`);
    try {
      assert.equal(f.status, 200);
      assert.match((await f.next()) ?? "", / upload "old\.txt" 1$/);
      await upload(s, "new.txt", "xy");
      assert.match((await f.next()) ?? "", / upload "new\.txt" 2$/);
    } finally {
      await f.close();
    }
    assert.ok(await alive(s), "the app answers after it");
  } finally {
    await s.stop();
  }
});
