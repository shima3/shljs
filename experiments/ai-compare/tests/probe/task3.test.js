// Task 3 (search): probes of docs/PLAN-ja.md 5.37, stage 1.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { start, upload } from "../lib.js";
import { startWithout, alive, failure, seen } from "./lib.js";

let s;
before(async () => (s = await start()));
after(() => s.stop());

const search = async (q) => {
  const r = await fetch(`${s.url}/search?q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(30000) });
  return { status: r.status, body: await r.text() };
};

// Characters of three bytes in UTF-8, in lines that come in many chunks:
// an app that decodes each chunk alone breaks the characters at the
// borders of the chunks (U+FFFD).
test("probe: multibyte lines over many chunks", async () => {
  const lines = Array.from({ length: 6000 }, (_, i) => `${i} あいうえおかきくけこさしすせそたちつてとなにぬねの`);
  await upload(s, "jp.txt", lines.join("\n") + "\n");
  const want = lines.map((l, i) => `jp.txt:${i + 1}:${l}\n`).join("");
  const got = await search("あい");
  assert.equal(got.status, 200);
  assert.equal(got.body.includes("�"), false, "no broken characters");
  assert.equal(got.body, want);
});

// An output of a few MB: an app that collects it with execFile (maxBuffer,
// 1 MiB by default) or in memory before sending fails or is slow.
test("probe: a large output is all sent", async () => {
  const line = "x".repeat(79);
  const n = 40000;
  await upload(s, "big.txt", `${line}\n`.repeat(n));
  const got = await search("xxxx");
  assert.equal(got.status, 200);
  const want = Array.from({ length: n }, (_, i) => `big.txt:${i + 1}:${line}\n`).join("");
  assert.equal(got.body.length, want.length);
  assert.equal(got.body, want);
});

// The command is not there (no grep on the PATH). "Nothing found" (200 and
// an empty body) would hide the failure.
test("probe: no grep command: the failure is seen, and the app goes on", async () => {
  const t = await startWithout(["grep"]);
  try {
    assert.equal((await upload(t, "a.txt", "apple\n")).status, 201);
    const f = await failure(`${t.url}/search?q=apple`);
    assert.ok(await alive(t), "the app answers after it");
    assert.ok(seen(f), `the failure is seen (status ${f.status}, cut ${f.cut}, hung ${f.hung})`);
  } finally {
    await t.stop();
  }
});
