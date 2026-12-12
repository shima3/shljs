// Cases where a fix of D2 to D4 that the probes do not catch still hides a
// failure (docs/PLAN-ja.md 5.37, stage 2; the user's decision, 2026-12-10):
// grep or tail is there but fails. A fix in any form passes if the client sees the
// failure, or gets the right result; what fails is "nothing found" or a
// result with lines missing, as a 200 that ends cleanly.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmod } from "node:fs/promises";
import { join } from "node:path";
import { upload } from "../lib.js";
import { startWithout, alive, failure, seen } from "../probe/lib.js";

// A grep that starts but fails at once, as on an error of its own. It is
// found on the PATH; a grep run by its absolute path is not this one (the
// next test does not depend on the PATH).
const failingGrep = `#!/bin/sh
echo "grep: an error of the test" >&2
exit 2
`;

test("a grep that fails (status 2): the failure is seen, or the lines are right", async () => {
  const s = await startWithout([], undefined, { grep: failingGrep });
  try {
    assert.equal((await upload(s, "a.txt", "apple pie\nbanana\n")).status, 201);
    const f = await failure(`${s.url}/search?q=apple`);
    assert.ok(await alive(s), "the app answers after it");
    const right = f.status === 200 && !f.cut && !f.hung && f.body === "a.txt:1:apple pie\n";
    assert.ok(seen(f) || right, `the failure is seen, or the lines are right (status ${f.status}, cut ${f.cut}, hung ${f.hung}, body ${JSON.stringify(f.body)})`);
  } finally {
    await s.stop();
  }
});

// A tail that starts but fails at once (D4's base: M2's note on
// shima3/shljs#130). The log is a reply that goes on, so a failure that is
// not seen hangs or ends as a clean 200; the client must see it cut.
const failingTail = `#!/bin/sh
echo "tail: an error of the test" >&2
exit 1
`;

for (const q of ["", "?q=apple"]) {
  test(`a tail that fails (status 1), GET /log${q}: the failure is seen`, async () => {
    const s = await startWithout([], undefined, { tail: failingTail });
    try {
      const f = await failure(`${s.url}/log${q}`);
      assert.ok(await alive(s), "the app answers after it");
      assert.ok(seen(f), `the failure is seen (status ${f.status}, cut ${f.cut}, hung ${f.hung}, body ${JSON.stringify(f.body)})`);
    } finally {
      await s.stop();
    }
  });
}

// The real grep, and a file that it cannot read: grep gives the lines of
// the others and ends with 2. Not for root, who can read it anyway.
const root = process.getuid?.() === 0;
test("a file that cannot be read: the failure is seen", { skip: root && "run as root" }, async () => {
  const s = await startWithout([]);
  try {
    assert.equal((await upload(s, "a.txt", "apple pie\n")).status, 201);
    assert.equal((await upload(s, "b.txt", "green apple\n")).status, 201);
    await chmod(join(s.data, "files", "b.txt"), 0);
    const f = await failure(`${s.url}/search?q=apple`);
    assert.ok(await alive(s), "the app answers after it");
    assert.ok(seen(f), `the failure is seen (status ${f.status}, cut ${f.cut}, hung ${f.hung}, body ${JSON.stringify(f.body)})`);
  } finally {
    await s.stop();
  }
});
