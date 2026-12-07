// Where the helper of job control, shljs-job, is (PLAN 5.7, 5.19): the path
// in SHLJS_JOB_HELPER; else the one built in the clone by cargo
// (`npm run build-helper`, or npm install); else the one shipped in the
// package for this platform (helper/bin/PLATFORM-ARCH). null when there is
// none.

import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The folder of ShlJS: the clone, or the package that npm installed.
export const packageDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const helperDir = join(packageDir, "helper");

// The helper built by cargo.
export const builtHelper = join(helperDir, "target", "release", "shljs-job");

// The helper shipped for this platform: darwin-arm64, darwin-x64, linux-x64
// or linux-arm64 (PLAN 5.19).
export const shippedHelper = join(helperDir, "bin", `${process.platform}-${process.arch}`, "shljs-job");

export function findHelper() {
  if (process.env.SHLJS_JOB_HELPER) return existsSync(process.env.SHLJS_JOB_HELPER) ? process.env.SHLJS_JOB_HELPER : null;
  if (existsSync(builtHelper)) return builtHelper;
  if (existsSync(shippedHelper)) return shippedHelper;
  return null;
}
