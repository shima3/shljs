// node mannwhitney.mjs: the test of rule 5 (PLAN 5.37 "レビュー実験の D6 と REFERENCE.md 3 節の回").
// Exact two-sided Mann-Whitney U on analysis.tsv: for each pair of versions (A-B, the test; A-C and
// C-B, only added), on the token sum and on the output tokens alone. Ties take the mean rank. The
// exact p: all C(8,4) = 70 ways to put the 8 values in two groups of 4 are enumerated, with the
// ranks as they are (so ties are handled exactly too); p = the share of splits whose U is at least
// as far from its mean (n1 n2 / 2 = 8) as the observed U, so p >= 2/70 = 0.029.
import { readFileSync } from "node:fs";
const rows = readFileSync("analysis.tsv", "utf8").trim().split("\n").slice(1).map((l) => l.split("\t"));
const of = (v, col) => rows.filter((r) => r[1][0] === v).map((r) => Number(r[col]));
function ranks(xs) { const s = xs.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]); const r = Array(xs.length);
  for (let i = 0; i < s.length;) { let j = i; while (j + 1 < s.length && s[j + 1][0] === s[i][0]) j++;
    for (let k = i; k <= j; k++) r[s[k][1]] = (i + j) / 2 + 1; i = j + 1; } return r; }
function combos(n, k, start = 0, acc = [], out = []) { if (acc.length === k) { out.push([...acc]); return out; }
  for (let i = start; i < n; i++) { acc.push(i); combos(n, k, i + 1, acc, out); acc.pop(); } return out; }
function test(x, y) {
  const all = [...x, ...y], r = ranks(all), n1 = x.length, n2 = y.length, mu = n1 * n2 / 2;
  const U = (idx) => idx.reduce((s, i) => s + r[i], 0) - n1 * (n1 + 1) / 2;
  const u = U([...Array(n1).keys()]); const cs = combos(n1 + n2, n1);
  const p = cs.filter((c) => Math.abs(U(c) - mu) >= Math.abs(u - mu) - 1e-9).length / cs.length;
  return { U: u, p };
}
const SUM = 7, OUT = 3;
for (const [a, b, note] of [["A", "B", "the test"], ["A", "C", "added only"], ["C", "B", "added only"]])
  for (const [col, what] of [[SUM, "sum"], [OUT, "output"]]) {
    const x = of(a, col), y = of(b, col), t = test(x, y);
    console.log(`${a}-${b}\t${what}\t${a}=${x.join(",")}\t${b}=${y.join(",")}\tU(${a})=${t.U}\tp=${t.p.toFixed(4)} (${Math.round(t.p * 70)}/70)\t${note}`);
  }
