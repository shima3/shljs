// The addon of brushroom (ShlJS, docs/PLAN-ja.md 5.54): shljs-brush.node
// next to this file; else the library that cargo built in
// brush/target/release (`npm run build-brush` in the clone); else the
// package of this machine's OS and CPU, which npm installs from the
// optionalDependencies (PLAN 5.54 stage 4). The published package has no
// target/, and in a clone the package may be older than what is built.
// Throws MODULE_NOT_FOUND when there is none, as require does.
const { existsSync } = require("node:fs");
const { join } = require("node:path");

// The name of the package for this machine, as brush/pack.js makes them;
// undefined where there is none (Linux with musl, for one).
function osPackage() {
  const { platform, arch } = process;
  if (platform === "darwin" && arch === "arm64") return "darwin-arm64";
  if (platform === "win32" && arch === "x64") return "win32-x64-msvc";
  if (platform === "linux" && (arch === "x64" || arch === "arm64")) {
    const glibc = process.report?.getReport?.().header?.glibcVersionRuntime;
    if (glibc) return `linux-${arch}-gnu`;
  }
  return undefined;
}

function dlopen(file) {
  const m = { exports: {} };
  process.dlopen(m, file);
  return m.exports;
}

const next = join(__dirname, "shljs-brush.node");
const lib = { darwin: "libshljs_brush.dylib", win32: "shljs_brush.dll" }[process.platform] ?? "libshljs_brush.so";
const built = join(__dirname, "target", "release", lib);
const os = osPackage();
const name = os && `@shima3/shljs-brush-${os}`;

if (existsSync(next)) {
  module.exports = dlopen(next);
} else if (existsSync(built)) {
  module.exports = dlopen(built);
} else {
  let found;
  if (name) {
    try {
      found = require(name);
    } catch (e) {
      if (e.code !== "MODULE_NOT_FOUND") throw e;
    }
  }
  if (found) {
    module.exports = found;
  } else {
    const e = new Error(`shljs-brush: the addon is not there (${[next, built, name].filter(Boolean).join(", ")})`);
    e.code = "MODULE_NOT_FOUND";
    throw e;
  }
}
