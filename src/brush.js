// Where the addon of brushroom is (PLAN 5.54): the file in SHLJS_BRUSH; else
// the one of brush/ in the clone, built by cargo (`npm run build-brush`);
// else the package @shima3/shljs-brush. The clone comes first because the
// package may be older than its src/. null when there is none.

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
  for (const name of [join(packageDir, "brush", "index.cjs"), "@shima3/shljs-brush"]) {
    try {
      loaded = require(name);
      return loaded;
    } catch (e) {
      if (e.code !== "MODULE_NOT_FOUND") throw e;
    }
  }
  return loaded;
}

// Whether the addon is too old for shljs --brush: 0.1.0 on npm has
// brushroom, but not these.
export const brushIsOld = (brush) => ["incomplete", "splitForms", "cwd"].some((name) => typeof brush[name] !== "function");
