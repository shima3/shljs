// What the probes use (docs/PLAN-ja.md 5.37, stage 1): tests of mistakes
// that the hidden tests of 5.35 do not poke, put to the apps that 5.35 left
// in results/. They are not given to the AI.
import { mkdtemp, readdir, symlink, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { start } from "../lib.js";

// An environment whose PATH has every command of this one but those named:
// a folder of links, made for the test and removed by stop(). fakes: a
// script for a name, put in its place (tests/debug/failing.test.js).
export async function startWithout(names, given, fakes = {}) {
  const bin = await mkdtemp(join(tmpdir(), "ai-compare-bin-"));
  const seen = new Set([...names, ...Object.keys(fakes)]);
  for (const [name, script] of Object.entries(fakes)) await writeFile(join(bin, name), script, { mode: 0o755 });
  for (const dir of (process.env.PATH ?? "").split(":")) {
    if (!dir) continue;
    let entries;
    try {
      entries = await readdir(dir);
    } catch {
      continue;
    }
    for (const e of entries) {
      if (seen.has(e)) continue;
      seen.add(e);
      await symlink(join(dir, e), join(bin, e)).catch(() => {});
    }
  }
  const s = await start(given, { env: { ...process.env, PATH: bin } });
  const stop = s.stop;
  s.stop = async (opts) => {
    await stop(opts);
    await rm(bin, { recursive: true, force: true });
  };
  return s;
}

// The app still answers: GET /files gives 200 within ms.
export async function alive(s, ms = 5000) {
  try {
    const r = await fetch(`${s.url}/files`, { signal: AbortSignal.timeout(ms) });
    await r.arrayBuffer();
    return r.status === 200;
  } catch {
    return false;
  }
}

// How a request that cannot succeed ended: { status, cut, hung, body }.
// cut: the body did not end cleanly (the app destroyed the response, or
// the connection failed). hung: nothing ended it within ms (a response
// that goes on, as GET /log, and gives no sign of the failure).
export async function failure(url, ms = 3000) {
  const ac = new AbortController();
  let hung = false;
  const timer = setTimeout(() => {
    hung = true;
    ac.abort();
  }, ms);
  try {
    const r = await fetch(url, { signal: ac.signal });
    try {
      const body = await r.text();
      return { status: r.status, cut: false, hung, body };
    } catch {
      return { status: r.status, cut: !hung, hung, body: "" };
    }
  } catch {
    return { status: 0, cut: !hung, hung, body: "" };
  } finally {
    clearTimeout(timer);
  }
}

// A failure that the client can see: a status of 500 or more, or a body
// that did not end cleanly. A 200 that ends cleanly says that all went
// well; one that hangs says nothing.
export const seen = (f) => f.status >= 500 || f.cut;
