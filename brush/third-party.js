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
// The texts of the licenses that offer neither MIT nor the Unlicense, as the
// crates have them (LICENSE*, COPYING*, NOTICE*).
const others = crates.filter((p) => !/\b(MIT|Unlicense)\b/.test(p.license ?? ""));
if (others.length) out.push("## The licenses that are not MIT", "");
for (const p of others) {
  const dir = join(p.manifest_path, "..");
  const files = readdirSync(dir).filter((f) => /^(LICEN[CS]E|COPYING|NOTICE)/i.test(f)).sort();
  out.push(`### ${p.name} ${p.version} (${p.license})`, "");
  if (!files.length) out.push("(The crate has no file of its license.)", "");
  for (const f of files) out.push(`${f}:`, "", "```", readFileSync(join(dir, f), "utf8").trim(), "```", "");
}
writeFileSync(join(__dirname, "THIRD-PARTY.md"), out.join("\n"));
console.log(`brush/THIRD-PARTY.md: ${crates.length} crates`);
