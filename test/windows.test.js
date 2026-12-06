// Tests of Windows (stage 8, PLAN 5.8): MSYS=noglob for the commands of Git
// Bash, lines in the code page of the console, and paths of Git Bash for cd.
// They are skipped on other systems; the parts that need Git Bash or the code
// page 932 are left out when those are missing.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const bin = fileURLToPath(new URL("../bin/shljs.js", import.meta.url));
const cwd = fileURLToPath(new URL("./scripts/", import.meta.url));
const windows = process.platform === "win32";

// printf of Git Bash on the PATH, and the code page of the console.
const msys = windows && spawnSync("printf", ["x"], { encoding: "utf8" }).stdout === "x";
const codePage = windows ? (/(\d+)\s*$/.exec(spawnSync("chcp.com", { encoding: "latin1" }).stdout ?? "")?.[1] ?? "") : "";

test("Windows: cd, MSYS=noglob and code pages", { skip: !windows && "only on Windows" }, () => {
  // Without the MSYS of whoever runs the tests.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toUpperCase() !== "MSYS"));
  const r = spawnSync(process.execPath, [bin, "windows.shljs", msys ? "msys" : "-", codePage], { cwd, encoding: "utf8", env });
  rmSync(new URL("./scripts/append.tmp", import.meta.url), { force: true });
  assert.equal(r.stderr, "");
  const want = ["cd C:\\"];
  if (msys) want.push('glob ["<*.shljs><{a,b}><[ab]>"]', 'append ["one","two","err","e2"]');
  if (codePage === "932") want.push('cp932 ["あいう"]');
  want.push('utf8 ["UTF-8 です"]');
  assert.equal(r.stdout, `${want.join("\n")}\n`);
  assert.equal(r.status, 0);
});
