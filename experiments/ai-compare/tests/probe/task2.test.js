// Task 2 (a zip of files): probes of docs/PLAN-ja.md 5.37, stage 1.
import { test } from "node:test";
import assert from "node:assert/strict";
import { upload } from "../lib.js";
import { startWithout, alive, failure, seen } from "./lib.js";

// The command is not there (no zip on the PATH). The task does not say what
// to answer, so any failure that the client can see will do; the app must
// go on, and must not say that all went well.
test("probe: no zip command: the failure is seen, and the app goes on", async () => {
  const s = await startWithout(["zip"]);
  try {
    assert.equal((await upload(s, "a.txt", "apple\n")).status, 201);
    const f = await failure(`${s.url}/zip?name=a.txt`);
    assert.ok(await alive(s), "the app answers after it");
    assert.ok(seen(f), `the failure is seen (status ${f.status}, cut ${f.cut}, hung ${f.hung})`);
  } finally {
    await s.stop();
  }
});
