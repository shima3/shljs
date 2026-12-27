// Where the addon of brushroom is (PLAN 5.54): the file in SHLJS_BRUSH, else
// the package @shima3/shljs-brush. null when there is none. Its source is
// brush/ of shima3/brushjs.

import { existsSync } from "node:fs";
import { createRequire } from "node:module";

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
  } catch (e) {
    if (e.code !== "MODULE_NOT_FOUND") throw e;
  }
  return loaded;
}

// Whether the addon is too old for shljs --brush: 0.1.0 on npm has
// brushroom, but not these.
export const brushIsOld = (brush) => ["incomplete", "splitForms", "cwd"].some((name) => typeof brush[name] !== "function");
