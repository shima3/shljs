// The patterns of glob (PLAN 5.29), without the file system, for the
// transpiler and for shljs/glob. A pattern is a string in which \c stands
// for the character c; the other *, ?, [...] are the wildcards.
//
// Ported from consh-rs src/glob.rs (shima3/conma, consh/rust, MIT License)
// on 2026-12-07: escape, is_magic, unescape, matches and class. [^...] is
// added as [!...].

// The characters that a quoted part of a word has \ before.
export const SPECIAL = "*?[]!^-\\";

export function escape(s, chars = SPECIAL) {
  let out = "";
  for (const c of s) out += (chars.includes(c) ? "\\" : "") + c;
  return out;
}

export function unescape(p) {
  const c = [...p];
  let out = "";
  for (let i = 0; i < c.length; i++) {
    if (c[i] === "\\" && i + 1 < c.length) i++;
    out += c[i];
  }
  return out;
}

// Whether p has a wildcard without \ before it: *, ?, or a [ whose class
// is closed.
export function isPattern(p) {
  const c = [...p];
  for (let i = 0; i < c.length; i++) {
    if (c[i] === "\\") { i++; continue; }
    if (c[i] === "*" || c[i] === "?") return true;
    if (c[i] === "[" && classAt(c, i + 1, "").closed) return true;
  }
  return false;
}

// Whether the pattern p matches the whole name n.
export function matches(p, n) {
  return matchAt([...p], 0, [...n], 0);
}

function matchAt(p, pi, n, ni) {
  // A run of * as one, so that a long run does not take long.
  while (pi < p.length) {
    const c = p[pi];
    if (c === "*") {
      while (p[pi] === "*") pi++;
      if (pi === p.length) return true;
      for (let i = ni; i <= n.length; i++) if (matchAt(p, pi, n, i)) return true;
      return false;
    }
    if (ni === n.length) return false;
    const ch = n[ni];
    if (c === "?") { pi++; ni++; continue; }
    if (c === "[") {
      const k = classAt(p, pi + 1, ch);
      if (k.closed) {
        if (!k.found) return false;
        pi = k.after; ni++;
        continue;
      }
    }
    let lit = c;
    let after = pi + 1;
    if (c === "\\" && after < p.length) { lit = p[after]; after++; }
    if (lit !== ch) return false;
    pi = after; ni++;
  }
  return ni === n.length;
}

// The class that starts at i (after [): whether ch is in it, the position
// after its ], and whether it is closed.
function classAt(p, i, ch) {
  if (i >= p.length) return { found: false, after: i, closed: false };
  const negate = p[i] === "!" || p[i] === "^";
  const start = negate ? i + 1 : i;
  const code = ch === "" ? -1 : ch.codePointAt(0);
  let found = false;
  let j = start;
  for (;;) {
    if (j >= p.length) return { found: negate ? !found : found, after: j, closed: false };
    let c = p[j];
    let next = j + 1;
    if (c === "]" && j !== start) return { found: negate ? !found : found, after: next, closed: true };
    if (c === "\\" && next < p.length) { c = p[next]; next++; }
    const low = c.codePointAt(0);
    let high = low;
    let after = next;
    // A range c-d, if the - is not followed by ].
    if (next + 1 < p.length && p[next] === "-" && p[next + 1] !== "]") {
      let d = p[next + 1];
      after = next + 2;
      if (d === "\\" && after < p.length) { d = p[after]; after++; }
      high = d.codePointAt(0);
    }
    if (low <= code && code <= high) found = true;
    j = after;
  }
}
