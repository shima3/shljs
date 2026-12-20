// Finds and runs Rust's cargo, for `npm run build-helper`, `npm run
// build-brush` and the install script (docs/PLAN-ja.md 5.54, stage 4).
// cargo is found in PATH, else in the folder where rustup puts it
// ($CARGO_HOME/bin, or ~/.cargo/bin): a shell whose startup file does not
// read ~/.cargo/env has no cargo in PATH even when rustup installed it. When
// there is none, it says how to get it, instead of the shell's
// "cargo: command not found".
//
//   node helper/cargo.js helper    cargo build --release in helper/
//   node helper/cargo.js brush     cargo build --release in brush/
//
// cargo runs in the folder itself, so that it reads the folder's
// .cargo/config.toml (brush/ has one for Windows).

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const exe = process.platform === "win32" ? "cargo.exe" : "cargo";

// { cargo, dir }: the command, and the folder to put in PATH when it is not
// there (null when it is); null when there is no cargo.
export function findCargo() {
  if (!spawnSync("cargo", ["--version"], { stdio: "ignore" }).error) return { cargo: "cargo", dir: null };
  const dir = join(process.env.CARGO_HOME || join(homedir(), ".cargo"), "bin");
  if (existsSync(join(dir, exe))) return { cargo: join(dir, exe), dir };
  return null;
}

// The environment for cargo: with its folder in PATH, for the tools it runs
// (rustc).
export function cargoEnv(found) {
  if (!found?.dir) return process.env;
  const key = Object.keys(process.env).find((k) => k.toUpperCase() === "PATH") ?? "PATH";
  return { ...process.env, [key]: `${found.dir}${delimiter}${process.env[key] ?? ""}` };
}

// How to put cargo in PATH, for this OS.
export const pathHint = process.platform === "win32"
  ? `open a new terminal, or add ${process.env.CARGO_HOME ? join(process.env.CARGO_HOME, "bin") : "%USERPROFILE%\\.cargo\\bin"} to PATH`
  : `run . "$HOME/.cargo/env", and add that line to the startup file of your shell (~/.bash_profile for bash, ~/.zshenv for zsh)`;

const builds = {
  helper: { script: "npm run build-helper", what: "the helper of job control" },
  brush: { script: "npm run build-brush", what: "the addon of brushroom", other: "Without cargo, the addon also comes from npm: npm install --no-save @shima3/shljs-brush (it may be older than brush/ of the clone)." },
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const name = process.argv[2];
  const build = builds[name];
  if (!build) {
    process.stderr.write(`usage: node helper/cargo.js ${Object.keys(builds).join("|")}\n`);
    process.exit(2);
  }
  const found = findCargo();
  if (!found) {
    const lines = [
      `shljs: ${build.script} needs Rust's cargo to build ${build.what}, and there is none.`,
      "  Install it with rustup: https://rustup.rs",
      `  If it is installed but not in PATH: ${pathHint}.`,
    ];
    if (build.other) lines.push(`  ${build.other}`);
    process.stderr.write(lines.join("\n") + "\n");
    process.exit(1);
  }
  if (found.dir) process.stderr.write(`shljs: cargo is not in PATH; using ${found.cargo}. To have it in PATH, ${pathHint}.\n`);
  const r = spawnSync(found.cargo, ["build", "--release"], { cwd: join(root, name), stdio: "inherit", env: cargoEnv(found) });
  if (r.error) {
    process.stderr.write(`shljs: ${found.cargo}: ${r.error.message}\n`);
    process.exit(1);
  }
  process.exit(r.status ?? 1);
}
