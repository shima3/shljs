#!/usr/bin/env node
// shljs [--emit] FILE [ARG ...]
// shljs [--sh]
// shljs --version
// Runs a ShlJS script, or with --emit prints the JavaScript it becomes.
// A .shljs file that the script imports is transpiled too. Without a file,
// it starts the interactive mode, in the shell mode with --sh.

import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { transpile, TranspileError } from "../src/transpile.js";
import { ShellError } from "../src/runtime.js";

const runtimeUrl = new URL("../src/runtime.js", import.meta.url).href;

function usage() {
  process.stderr.write("usage: shljs [--emit] FILE [ARG ...]\n       shljs [--sh]\n       shljs --version\n");
  process.exit(2);
}

const argv = process.argv.slice(2);
if (argv.length === 1 && argv[0] === "--version") {
  // The version is in package.json alone (PLAN 5.17).
  const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  process.stdout.write(`shljs ${version}\n`);
} else if (argv.length === 0 || (argv.length === 1 && argv[0] === "--sh")) {
  const { startRepl } = await import("../src/repl.js");
  startRepl({ shell: argv[0] === "--sh" });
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

  // The name of a file in messages: relative to the working directory when it
  // is under it.
  function shown(file) {
    const r = relative(process.cwd(), file);
    return r && !r.startsWith(`..${sep}`) && r !== ".." ? r : file;
  }

  function transpileFile(file) {
    return transpile(readFileSync(file, "utf8"), {
      file: shown(file), runtimeUrl, warn: (message) => process.stderr.write(`shljs: warning: ${message}\n`),
    });
  }

  try {
    if (emit) {
      process.stdout.write(transpileFile(path));
      process.exit(0);
    }
    registerHooks({
      // `import { DataStream, ShellError } from "shljs"` gives the runtime.
      resolve(specifier, context, nextResolve) {
        if (specifier === "shljs") return { url: runtimeUrl, shortCircuit: true };
        return nextResolve(specifier, context);
      },
      load(url, context, nextLoad) {
        if (url === entryUrl || url.endsWith(".shljs")) {
          return { format: "module", source: transpileFile(fileURLToPath(url)), shortCircuit: true };
        }
        return nextLoad(url, context);
      },
    });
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
