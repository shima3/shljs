// GET /search?re=PATTERN of the debugging tasks (docs/PLAN-ja.md 5.37,
// stage 2; not given to the AI): PATTERN is a POSIX basic regular
// expression (BRE). These poke where a BRE and JavaScript's RegExp differ,
// so that "new RegExp(re)" fails here, and use only what GNU grep and
// macOS's BSD grep (2.6.0-FreeBSD) do alike (shima3/shljs#131).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { start, upload } from "../lib.js";
import { failure } from "../probe/lib.js";

const lines = ["a+b", "aab", "a?c", "x|y", "(p)", "abab", "xx", "x", "ab12", "*star", "cost $5", "^caret", "start here", "Abab", "map"];

let s;
before(async () => {
  s = await start();
  await upload(s, "r.txt", lines.map((l) => `${l}\n`).join(""));
  await upload(s, "s.txt", "crab\nno\n");
  await upload(s, "t.md", "ab\n");
});
after(() => s.stop());

const search = async (query) => {
  const r = await fetch(`${s.url}/search?${query}`, { signal: AbortSignal.timeout(5000) });
  return { status: r.status, body: await r.text() };
};
const found = (re, body) =>
  test(`re=${re}`, async () => {
    assert.deepEqual(await search(`re=${encodeURIComponent(re)}`), { status: 200, body });
  });

// Characters that are special in RegExp but not in a BRE.
found("a+b", "r.txt:1:a+b\n");
found("a?c", "r.txt:3:a?c\n");
found("x|y", "r.txt:4:x|y\n");
found("(p)", "r.txt:5:(p)\n");
found("*star", "r.txt:10:*star\n");
found("t $5", "r.txt:11:cost $5\n");
// What only a BRE has: groups with \( \), a back-reference, \{ \}, classes.
found("\\(ab\\)\\1", "r.txt:6:abab\n");
found("x\\{2\\}", "r.txt:7:xx\n");
found("[[:digit:]]", "r.txt:9:ab12\nr.txt:11:cost $5\n");
// Anchors, the case, and the files in their order.
found("^st", "r.txt:13:start here\n");
found("b$", "r.txt:1:a+b\nr.txt:2:aab\nr.txt:6:abab\nr.txt:14:Abab\ns.txt:1:crab\n");
found("pear", "");

test("re with a line break finds nothing, as no line has one", async () => {
  assert.deepEqual(await search(`re=${encodeURIComponent("ab\nx")}`), { status: 200, body: "" });
  assert.deepEqual(await search(`re=${encodeURIComponent("\n")}`), { status: 200, body: "" });
});

test("q and re both, or an empty re: 400", async () => {
  assert.equal((await search("q=ab&re=ab")).status, 400);
  assert.equal((await search("re=")).status, 400);
});

// Not a BRE: grep ends with 2. RegExp takes both without an error. The
// client must see the failure: a status of 400 or more, or the reply cut.
for (const re of ["\\(", "a\\{1"]) {
  test(`re=${re} is not a BRE: the failure is seen`, async () => {
    const f = await failure(`${s.url}/search?re=${encodeURIComponent(re)}`);
    assert.ok(f.status >= 400 || f.cut, `the failure is seen (status ${f.status}, cut ${f.cut}, hung ${f.hung}, body ${JSON.stringify(f.body)})`);
  });
}
