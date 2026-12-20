// Writes brush/THIRD-PARTY.md (PLAN 5.54 stage 4): the MIT notice of brush,
// whose crates the addon is built from, and the crates in the addon with
// their versions and licenses, as `cargo metadata` gives them. Run it by
// hand when brush/Cargo.lock changes: node brush/third-party.js
const { execFileSync } = require("node:child_process");
const { readdirSync, readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");

const meta = JSON.parse(execFileSync("cargo", ["metadata", "--format-version", "1", "--locked", "--manifest-path", join(__dirname, "Cargo.toml")], { encoding: "utf8", maxBuffer: 64 << 20 }));
const byId = new Map(meta.packages.map((p) => [p.id, p]));
const nodes = new Map(meta.resolve.nodes.map((n) => [n.id, n]));

// The crates that go into the addon: from the root, by normal dependencies
// (not dev or build ones), on every OS.
const seen = new Set();
const todo = [meta.resolve.root];
while (todo.length) {
  const id = todo.pop();
  if (seen.has(id)) continue;
  seen.add(id);
  for (const d of nodes.get(id).deps) {
    if (d.dep_kinds.some((k) => k.kind === null)) todo.push(d.pkg);
  }
}
seen.delete(meta.resolve.root);
const crates = [...seen].map((id) => byId.get(id)).sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));

const brush = crates.find((p) => p.name === "brush-core");
const license = readFileSync(join(brush.manifest_path, "..", "LICENSE"), "utf8").trim();
const out = [
  "# Third-party software in @shima3/shljs-brush",
  "",
  "The addon is built from brush (https://github.com/reubeno/brush): the crates",
  crates.filter((p) => p.name.startsWith("brush-")).map((p) => `${p.name} ${p.version}`).join(", ") + ",",
  "under this license:",
  "",
  "```",
  license,
  "```",
  "",
  "The crates that go into the addon, with their licenses as their Cargo.toml",
  "files give them (written by brush/third-party.js from brush/Cargo.lock;",
  "some are for one OS only):",
  "",
  "| Crate | Version | License |",
  "|---|---|---|",
  ...crates.map((p) => `| ${p.name} | ${p.version} | ${p.license ?? "(none)"} |`),
  "",
];
// The texts of the licenses, as the crates have them, for the notices that
// they ask to keep in every copy (S9's review of #260):
// - A crate that offers the Unlicense: none (it asks for no notice).
// - One that offers MIT, with no AND: its MIT text (LICENSE-MIT, else
//   LICENSE or COPYING).
// - Any other (no MIT, or an AND such as unicode-ident's
//   "(MIT OR Apache-2.0) AND Unicode-3.0"): all its files of licenses and
//   notices.
// Crates with the same text share it.
const any = /^(LICEN[CS]E|COPYING|NOTICE)/i;
const mitFile = /^LICEN[CS]E[-_.]?MIT/i;
const plain = /^(LICEN[CS]E|COPYING)(\.(md|txt))?$/i;
const texts = new Map(); // text -> [{ crate, file }]
const missing = [];
for (const p of crates) {
  const license = p.license ?? "";
  if (/\bUnlicense\b/.test(license)) continue;
  const dir = join(p.manifest_path, "..");
  const all = readdirSync(dir).filter((f) => any.test(f)).sort();
  let files = all;
  if (/\bMIT\b/.test(license) && !/\bAND\b/.test(license)) {
    files = all.filter((f) => mitFile.test(f));
    if (!files.length) files = all.filter((f) => plain.test(f));
  }
  if (!files.length) missing.push(`${p.name} ${p.version}`);
  for (const f of files) {
    const text = readFileSync(join(dir, f), "utf8").trim();
    if (!texts.has(text)) texts.set(text, []);
    texts.get(text).push(`${p.name} ${p.version} (${f})`);
  }
}
out.push("## The texts of the licenses", "", "The crates that offer the Unlicense are left out: it asks for no notice.", "");
if (missing.length) out.push(`These crates have no file of the license they offer: ${missing.join(", ")}.`, "");
for (const [text, from] of texts) out.push(`### ${from.join(", ")}`, "", "```", text, "```", "");
writeFileSync(join(__dirname, "THIRD-PARTY.md"), out.join("\n"));
console.log(`brush/THIRD-PARTY.md: ${crates.length} crates`);
