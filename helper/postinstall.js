// Builds the helper of job control when ShlJS is installed (npm's
// postinstall, docs/PLAN-ja.md 5.7, 5.19), if the package has none for this
// platform and cargo is there. It never fails the install: without the
// helper, ShlJS runs without job control and says so, with how to get cargo,
// at the start of the interactive mode. `npm run build-helper` builds it
// later.

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { shippedHelper } from "../src/helper.js";
import { cargoEnv, findCargo } from "./cargo.js";

const manifest = join(dirname(fileURLToPath(import.meta.url)), "Cargo.toml");

function note(message) {
  process.stderr.write(`shljs: ${message}; job control needs \`npm run build-helper\`\n`);
}

if (process.platform === "win32") {
  // The helper builds on macOS and Linux only; Windows has no job control.
} else if (existsSync(shippedHelper)) {
  // The package has one for this platform (PLAN 5.19).
} else if (!findCargo()) {
  note("the helper is not built (no cargo)");
} else {
  // cargo in PATH, or in ~/.cargo/bin (helper/cargo.js).
  const found = findCargo();
  const r = spawnSync(found.cargo, ["build", "--release", "--manifest-path", manifest], { stdio: "inherit", env: cargoEnv(found) });
  if (r.status !== 0) note("the helper could not be built");
}
