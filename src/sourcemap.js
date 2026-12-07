// The source maps of the transpiler (PLAN 5.34): from the points where a
// part of the output came from a place in the source, a source map
// (version 3), as a comment to put at the end of the output. No package:
// the mappings are Base64 VLQ, which is short to write.

const BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

// A number in Base64 VLQ: the sign in the lowest bit, then five bits a digit,
// lowest first, with 32 on every digit but the last.
function vlq(n) {
  let v = n < 0 ? (-n << 1) | 1 : n << 1;
  let out = "";
  do {
    let digit = v & 31;
    v >>>= 5;
    if (v > 0) digit |= 32;
    out += BASE64[digit];
  } while (v > 0);
  return out;
}

// The offsets where the lines of text begin.
function lineStarts(text) {
  const starts = [0];
  for (let i = text.indexOf("\n"); i >= 0; i = text.indexOf("\n", i + 1)) starts.push(i + 1);
  return starts;
}

// An offset as [line, column], both from 0 (columns in UTF-16 units, as the
// offsets of a JavaScript string are).
function position(starts, offset) {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= offset) lo = mid;
    else hi = mid - 1;
  }
  return [lo, offset - starts[lo]];
}

const isWordChar = (c) => /[A-Za-z0-9_$\u0080-￿]/.test(c);
const isBlank = (c) => c === " " || c === "\t" || c === "\r" || c === "\n";

// The points of text copied as it is: src[start, end) at out offset at. A
// point at the start, at the start of each line, and where a word or a sign
// begins: a consumer gives the place of the nearest point before a position,
// without adding the distance from it, so a point a line is not enough
// (PLAN 5.34). Blanks and signs, not a tokenizer: the tokens of JavaScript
// begin at such places, and a few more points do no harm.
export function copyPoints(points, src, start, end, at) {
  for (let p = start; p < end; p++) {
    const c = src[p];
    if (c === "\n") continue;
    const prev = p > start ? src[p - 1] : null;
    if (prev === null || prev === "\n" || (!isBlank(c) && (isBlank(prev) || !isWordChar(c) || !isWordChar(prev)))) {
      points.push([at + p - start, p]);
    }
  }
}

// The source map of code made from src, as the comment that ends code.
// points: [offset in code, offset in src], in the order of the first.
// source: the URL of src (a file: URL, or a path on the server of the
// browser runtime).
export function sourceMapComment(code, src, points, source) {
  const codeStarts = lineStarts(code);
  const srcStarts = lineStarts(src);
  const lines = [];
  let prevSrcLine = 0;
  let prevSrcCol = 0;
  let lastAt = -1;
  for (let k = 0; k < points.length; k++) {
    const [at, from] = points[k];
    // Of points at the same place in code, the last.
    if (k + 1 < points.length && points[k + 1][0] === at) continue;
    if (at === lastAt || at >= code.length) continue;
    lastAt = at;
    const [line, col] = position(codeStarts, at);
    const [srcLine, srcCol] = position(srcStarts, Math.min(from, src.length));
    while (lines.length <= line) lines.push({ segments: [], col: 0 });
    const l = lines[line];
    l.segments.push(vlq(col - l.col) + vlq(0) + vlq(srcLine - prevSrcLine) + vlq(srcCol - prevSrcCol));
    l.col = col;
    prevSrcLine = srcLine;
    prevSrcCol = srcCol;
  }
  const map = {
    version: 3,
    sources: [source],
    sourcesContent: [src],
    names: [],
    mappings: lines.map((l) => l.segments.join(",")).join(";"),
  };
  return `\n//# sourceMappingURL=data:application/json;charset=utf-8;base64,${Buffer.from(JSON.stringify(map)).toString("base64")}\n`;
}

// The marks of the parts of the source that the generated code of a command
// line copies (the expressions of `${...}` and templates): the generator
// writes a mark in place of each, and marks() puts them back, noting where
// each went, so that the source map points into them (S9's review,
// shima3/shljs#94).
export const mark = (srcAt, text) => `\0${srcAt}:${text.length}\0`;

// text with its marks replaced by the parts of src, and the parts as
// [offset in text, offset in src, length].
export function unmark(src, text) {
  const parts = [];
  let out = "";
  let at = 0;
  for (const m of text.matchAll(/\0(\d+):(\d+)\0/g)) {
    const from = Number(m[1]);
    const len = Number(m[2]);
    out += text.slice(at, m.index);
    parts.push([out.length, from, len]);
    out += src.slice(from, from + len);
    at = m.index + m[0].length;
  }
  return { text: out + text.slice(at), parts };
}
