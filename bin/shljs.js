#!/usr/bin/env node
// shljs [--emit] FILE [ARG ...]
// shljs [--sh | --brush] [--norc]
// shljs --version
// Runs a ShlJS script, or with --emit prints the JavaScript it becomes.
// A .shljs file that the script imports is transpiled too. Without a file,
// it starts the interactive mode, in the shell mode with --sh, or in brush
// with --brush (PLAN 5.54), after the rc file (PLAN 5.20) unless --norc.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { TranspileError } from "../src/transpile.js";
import { ShellError } from "../src/runtime.js";
import { installHooks, transpileFile } from "../src/hooks.js";

function usage() {
  process.stderr.write("usage: shljs [--emit] FILE [ARG ...]\n       shljs [--sh | --brush] [--norc]\n       shljs --version\n");
  process.exit(2);
}

const argv = process.argv.slice(2);
// The options of the interactive mode, each at most once, in any order.
const replOptions = argv.every((a, k) => (a === "--sh" || a === "--brush" || a === "--norc") && argv.indexOf(a) === k) && !(argv.includes("--sh") && argv.includes("--brush"));
if (argv.length === 1 && argv[0] === "--version") {
  // The version is in package.json alone (PLAN 5.17).
  const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  process.stdout.write(`shljs ${version}\n`);
} else if (replOptions) {
  let brush = null;
  if (argv.includes("--brush")) {
    const { brushIsOld, loadBrush } = await import("../src/brush.js");
    brush = loadBrush();
    if (!brush) {
      process.stderr.write("shljs: --brush: the addon of brush is not there: install @shima3/shljs-brush, or run npm run build-brush in the clone of ShlJS\n");
      process.exit(127);
    }
    if (brushIsOld(brush)) {
      process.stderr.write("shljs: --brush: the addon of brush is too old: run npm run build-brush in the clone of ShlJS, or install a newer @shima3/shljs-brush\n");
      process.exit(127);
    }
  }
  const { startRepl } = await import("../src/repl.js");
  startRepl({ shell: argv.includes("--sh"), rc: !argv.includes("--norc"), brush });
} else {
  await runScript(argv);
}

// Runs a script, or prints what it becomes (--emit).
async function runScript(argv) {
  let emit = false;
  if (argv[0] === "--emit") { emit = true; argv.shift(); }
  if (argv.length === 0 || argv[0].startsWith("-")) usage();
  const path = resolve(argv[0]);
  const entryUrl = pathToFileURL(path).href;

  try {
    if (emit) {
      process.stdout.write(transpileFile(path, { sourceMap: false }));
      process.exit(0);
    }
    // Exceptions point into the .shljs files, and the coverage of the tests
    // maps back to them; before the script is imported, so that its source
    // map is read (PLAN 5.34, S9's review of shima3/shljs#94).
    process.setSourceMapsEnabled(true);
    installHooks({ entryUrl });
    process.argv = [process.argv[0], path, ...argv.slice(1)];
    await import(entryUrl);
  } catch (e) {
    if (e instanceof TranspileError) {
      process.stderr.write(`shljs: ${e.message}\n`);
      process.exit(2);
    }
    if (e instanceof ShellError) {
      process.stderr.write(`shljs: ${e.file}:${e.line}: ${e.message}\n`);
      process.exit(e.status);
    }
    throw e;
  }
}
