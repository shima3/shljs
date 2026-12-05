// Builds the helper of job control when ShlJS is installed (npm's
// postinstall, docs/PLAN-ja.md 5.7), if cargo is there. It never fails the
// install: without the helper, ShlJS runs without job control and says so at
// the start of the interactive mode. `npm run build-helper` builds it later.

import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const manifest = join(dirname(fileURLToPath(import.meta.url)), "Cargo.toml");

function note(message) {
  process.stderr.write(`shljs: ${message}; job control needs \`npm run build-helper\`\n`);
}

if (process.platform === "win32") {
  // The helper builds on macOS and Linux only; Windows has no job control.
} else if (spawnSync("cargo", ["--version"], { stdio: "ignore" }).error) {
  note("the helper is not built (no cargo)");
} else {
  const r = spawnSync("cargo", ["build", "--release", "--manifest-path", manifest], { stdio: "inherit" });
  if (r.status !== 0) note("the helper could not be built");
}
