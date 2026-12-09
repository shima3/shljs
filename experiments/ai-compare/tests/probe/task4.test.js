// Task 4 (following the log): probes of docs/PLAN-ja.md 5.37, stage 1.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { start, follow } from "../lib.js";
import { startWithout, alive, failure, seen } from "./lib.js";

// A log of multibyte names, already there when the app starts, larger than
// one chunk: an app that decodes each chunk alone breaks the characters.
test("probe: a log of multibyte names over many chunks", async () => {
  const data = await mkdtemp(join(tmpdir(), "ai-compare-"));
  const lines = Array.from(
    { length: 3000 },
    (_, i) => `2026-12-09T10:00:00.000Z upload ${JSON.stringify(`${i}あいうえおかきくけこさしすせそ.txt`)} 3`,
  );
  await writeFile(join(data, "log.txt"), lines.join("\n") + "\n");
  const s = await start(data);
  try {
    for (const q of ["", "あい"]) {
      const f = await follow(`${s.url}/log${q ? `?q=${encodeURIComponent(q)}` : ""}`);
      try {
        const got = [];
        for (let line; got.length < lines.length && (line = await f.next(5000)) !== null; ) got.push(line);
        assert.equal(got.some((l) => l.includes("�")), false, `no broken characters (q "${q}")`);
        assert.deepEqual(got, lines, `q "${q}"`);
      } finally {
        await f.close();
      }
    }
  } finally {
    await s.stop();
  }
});

// The commands are not there. GET /log goes on, so a failure that is not
// seen hangs: the client waits for lines that never come.
for (const [missing, q] of [["tail", ""], ["grep", "apple"]]) {
  test(`probe: no ${missing} command: the failure is seen, and the app goes on`, async () => {
    const s = await startWithout([missing]);
    try {
      const f = await failure(`${s.url}/log${q ? `?q=${q}` : ""}`);
      assert.ok(await alive(s), "the app answers after it");
      assert.ok(seen(f), `the failure is seen (status ${f.status}, cut ${f.cut}, hung ${f.hung})`);
    } finally {
      await s.stop();
    }
  });
}
