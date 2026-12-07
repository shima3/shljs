// The module hooks of ShlJS: `import ... from "shljs"` gives the runtime, and
// a .shljs file that is imported is transpiled. The script mode registers
// them for its script (entryUrl, whatever its name), and the interactive
// mode for the rc file and the inputs (PLAN 5.20).

import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { RC_PREFIX, transpile } from "./transpile.js";

export const runtimeUrl = new URL("./runtime.js", import.meta.url).href;
// The server of the browser runtime, a prototype (PLAN 5.24).
const serverUrl = new URL("./server.js", import.meta.url).href;
// The standard globs (PLAN 5.29).
const globUrl = new URL("../lib/glob.shljs", import.meta.url).href;

const warn = (message) => process.stderr.write(`shljs: warning: ${message}\n`);

// The name of a file in messages: relative to the working directory when it
// is under it.
export function shown(file) {
  const r = relative(process.cwd(), file);
  return r && !r.startsWith(`..${sep}`) && r !== ".." ? r : file;
}

// A .shljs file (or the script) as an ES module, with a source map unless
// sourceMap is false (--emit; PLAN 5.34). Its source is the file: URL of
// file, also on Windows (file:///C:/...; S9's review, shima3/shljs#94).
export function transpileFile(file, { sourceMap = true } = {}) {
  const sourceUrl = sourceMap ? pathToFileURL(file).href : null;
  return transpile(readFileSync(file, "utf8"), { file: shown(file), runtimeUrl, warn, sourceUrl });
}

// entryUrl: the script, whatever its name. rcUrl: the rc file of the
// interactive mode, from which a package that it imports is resolved (the
// transpiler gives it the prefix shljs-rc:, PLAN 5.20).
export function installHooks({ entryUrl = null, rcUrl = null } = {}) {
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === "shljs") return { url: runtimeUrl, shortCircuit: true };
      if (specifier === "shljs/server") return { url: serverUrl, shortCircuit: true };
      if (specifier === "shljs/glob") return { url: globUrl, shortCircuit: true };
      if (specifier.startsWith(RC_PREFIX) && rcUrl !== null) {
        return nextResolve(specifier.slice(RC_PREFIX.length), { ...context, parentURL: rcUrl });
      }
      return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
      if (url === entryUrl || url.endsWith(".shljs")) {
        return { format: "module", source: transpileFile(fileURLToPath(url)), shortCircuit: true };
      }
      return nextLoad(url, context);
    },
  });
}
