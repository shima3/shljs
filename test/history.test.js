// The place of the history of the interactive mode (PLAN 5.56).
import { test } from "node:test";
import assert from "node:assert/strict";
import { homedir } from "node:os";
import { join } from "node:path";
import { historyPath } from "../src/repl.js";

function withState(value, f) {
  const before = process.env.XDG_STATE_HOME;
  if (value === undefined) delete process.env.XDG_STATE_HOME;
  else process.env.XDG_STATE_HOME = value;
  try {
    return f();
  } finally {
    if (before === undefined) delete process.env.XDG_STATE_HOME;
    else process.env.XDG_STATE_HOME = before;
  }
}

test("the history is in ~/.local/state/shljs, or in XDG_STATE_HOME (PLAN 5.56)", () => {
  const home = join(homedir(), ".local", "state", "shljs", "history");
  assert.equal(withState(undefined, historyPath), home);
  assert.equal(withState("", historyPath), home);
  assert.equal(withState("relative/state", historyPath), home);
  const abs = join(homedir(), "st");
  assert.equal(withState(abs, historyPath), join(abs, "shljs", "history"));
});
