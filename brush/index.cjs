// The addon of brushroom (ShlJS, docs/PLAN-ja.md 5.54): shljs-brush.node
// next to this file, as the package will have it, or the library that
// cargo built in brush/target/release (`npm run build-brush` in the clone).
// Throws MODULE_NOT_FOUND when there is none, as require does.
const { existsSync } = require("node:fs");
const { join } = require("node:path");

const lib = { darwin: "libshljs_brush.dylib", win32: "shljs_brush.dll" }[process.platform] ?? "libshljs_brush.so";
const files = [join(__dirname, "shljs-brush.node"), join(__dirname, "target", "release", lib)];
const file = files.find((f) => existsSync(f));
if (!file) {
  const e = new Error(`shljs-brush: the addon is not built (${files.join(", ")})`);
  e.code = "MODULE_NOT_FOUND";
  throw e;
}
const m = { exports: {} };
process.dlopen(m, file);
module.exports = m.exports;
