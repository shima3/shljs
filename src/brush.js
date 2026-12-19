// Where the addon of brushroom is (PLAN 5.54): the file in SHLJS_BRUSH; else
// the package @shima3/shljs-brush; else the one built in the clone by cargo
// (`npm run build-brush`). null when there is none.

import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { packageDir } from "./helper.js";

const require = createRequire(import.meta.url);
let loaded;

// Loads a file of a native addon, whatever its name ends with (.node,
// .dylib, .so, .dll).
function dlopen(path) {
  const module = { exports: {} };
  process.dlopen(module, path);
  return module.exports;
}

export function loadBrush() {
  if (loaded !== undefined) return loaded;
  loaded = null;
  if (process.env.SHLJS_BRUSH) {
    if (existsSync(process.env.SHLJS_BRUSH)) loaded = dlopen(process.env.SHLJS_BRUSH);
    return loaded;
  }
  try {
    loaded = require("@shima3/shljs-brush");
    return loaded;
  } catch (e) {
    if (e.code !== "MODULE_NOT_FOUND") throw e;
  }
  const index = join(packageDir, "brush", "index.cjs");
  try {
    if (existsSync(index)) loaded = require(index);
  } catch (e) {
    if (e.code !== "MODULE_NOT_FOUND") throw e;
  }
  return loaded;
}
