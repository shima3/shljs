// Runs the tests of the Emacs mode (editors/emacs, PLAN 5.9) with
// `emacs --batch`; skipped when Emacs is not installed.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const emacs = spawnSync("emacs", ["--version"], { encoding: "utf8" });
const skip = emacs.status === 0 ? false : "Emacs is not installed";

test("the Emacs mode (ERT)", { skip }, () => {
  const r = spawnSync("emacs", ["--batch", "-L", "editors/emacs", "-l", "test/emacs/shljs-mode-test.el", "-f", "ert-run-tests-batch-and-exit"], { cwd: root, encoding: "utf8", timeout: 60000 });
  // A loop in a font-lock matcher hangs Emacs; fail in a minute, not in the six hours of CI.
  assert.equal(r.error, undefined, `${r.error}\n${r.stderr}`);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /0 unexpected/);
});
