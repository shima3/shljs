// shljs/glob (PLAN 5.29): command functions that expand a pattern word, to
// import as glob: `import command { bash_like as glob } from "shljs/glob"`.
// They are also models for a glob of one's own (REFERENCE.md, section 20).
//
// The walk through the folders is ported from consh-rs src/glob.rs
// (shima3/conma, consh/rust, MIT License) on 2026-12-07; the matching is in
// pattern.js.

import { lstatSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { command, cwd, windowsPath } from "./runtime.js";
import { isPattern, matches, unescape } from "./pattern.js";

export { escape, isPattern, matches, unescape } from "./pattern.js";

const byCodePoints = (a, b) => {
  const x = [...a];
  const y = [...b];
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i].codePointAt(0) - y[i].codePointAt(0);
    if (d !== 0) return d;
  }
  return x.length - y.length;
};

// The path to read for dir, a folder as written ("" for the working
// directory). A path of Git Bash (/c/Users) is read as cd reads it (PLAN
// 5.8). A drive alone (C:) is its root, not the working directory of the
// drive, which Windows takes C: for (S9's review, #78).
const where = (dir) => resolve(cwd(), /^[A-Za-z]:$/.test(dir) ? `${dir}/` : windowsPath(dir === "" ? "." : dir));

// The entries of a folder, or null if it cannot be read.
function listdir(dir) {
  try {
    return readdirSync(where(dir), { withFileTypes: true });
  } catch {
    return null;
  }
}

// Whether a path is there, as the file system finds it (with or without
// case, as it does), as bash checks a part without a wildcard.
function exists(path) {
  try {
    lstatSync(where(path));
    return true;
  } catch {
    return false;
  }
}

const join = (prefix, name) => (prefix === "" ? name : prefix.endsWith("/") ? prefix + name : `${prefix}/${name}`);

// Whether a part of a pattern asks for names that begin with a dot.
const dotted = (part) => part.startsWith(".") || part.startsWith("\\.");

// The paths that match pattern, in the form written. globstar: whether a
// part `**` crosses folders (zsh). exact: whether a part without a
// wildcard is compared with the names of its folder, with case (shljs),
// rather than found by the file system (bash, zsh) (S9's review, #78).
export function expand(pattern, { globstar = false, exact = false } = {}) {
  const parts = pattern.split("/");
  if (pattern.startsWith("/")) return walk(["/"], parts.slice(1), globstar, exact);
  return walk([""], parts, globstar, exact);
}

// A drive (C:) or, on Windows, a part just after / (/c): not in a folder
// that can be listed.
const root = (p, name, k) => (k === 0 && /^[A-Za-z]:$/.test(name)) || (process.platform === "win32" && p === "/");

function walk(prefixes, parts, globstar, exact) {
  for (let k = 0; k < parts.length && prefixes.length > 0; k++) {
    const part = parts[k];
    const last = k === parts.length - 1;
    if (part === "") {
      // A / at the end: folders only.
      if (last) prefixes = prefixes.filter((p) => listdir(p) !== null).map((p) => join(p, ""));
      continue;
    }
    if (globstar && part === "**" && !last) {
      // `**/`: no folder or more, but those that begin with a dot.
      const all = [];
      const down = (p) => {
        all.push(p);
        for (const e of listdir(p) ?? []) if (e.isDirectory() && !e.name.startsWith(".")) down(join(p, e.name));
      };
      prefixes.forEach(down);
      prefixes = all;
      continue;
    }
    const out = [];
    if (isPattern(part)) {
      for (const p of prefixes) {
        for (const e of listdir(p) ?? []) {
          if (e.name.startsWith(".") && !dotted(part)) continue;
          if (matches(part, e.name)) out.push(join(p, e.name));
        }
      }
    } else {
      const name = unescape(part);
      for (const p of prefixes) {
        const path = join(p, name);
        if (exact) {
          if (root(p, name, k) || name === "." || name === ".." || (listdir(p) ?? []).some((e) => e.name === name)) out.push(path);
        } else if (!last || exists(path)) {
          out.push(path);
        }
      }
    }
    prefixes = out;
  }
  return prefixes;
}

// A command function that expands each of its arguments. noMatch: null to
// give the word as written, else the message of a failure.
function make(name, { noMatch, compare, globstar, exact = false }) {
  const f = async (args, input, output) => {
    for (const a of args) {
      const p = String(a);
      const names = expand(p, { globstar, exact }).sort(compare);
      if (names.length > 0) {
        for (const n of names) await output.put(n);
      } else if (noMatch === null) {
        await output.put(unescape(p));
      } else {
        process.stderr.write(`shljs: glob: ${noMatch}: ${unescape(p)}\n`);
        return 1;
      }
    }
    return 0;
  };
  Object.defineProperty(f, "name", { value: name });
  command(f);
  return f;
}

const locale = new Intl.Collator().compare;

export const bash_like = make("bash_like", { noMatch: null, compare: locale, globstar: false });
export const zsh_like = make("zsh_like", { noMatch: "no matches found", compare: locale, globstar: true });
export const shljs = make("shljs", { noMatch: "no match", compare: byCodePoints, globstar: false, exact: true });
