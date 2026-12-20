// Makes the folders of the npm packages of brushroom (docs/PLAN-ja.md 5.54,
// stage 4), for `npm pack` or `npm publish`:
//   node brush/pack.js main OUT        OUT/shljs-brush: @shima3/shljs-brush
//   node brush/pack.js NAME LIB OUT    OUT/shljs-brush-NAME: the package of
//                                      one OS, with LIB as shljs-brush.node
// NAME is one of the names in `targets`. It stops when the versions of
// brush/package.json, its optionalDependencies and brush/Cargo.toml differ.
const { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");

const targets = {
  "darwin-arm64": { os: ["darwin"], cpu: ["arm64"] },
  "linux-x64-gnu": { os: ["linux"], cpu: ["x64"], libc: ["glibc"] },
  "linux-arm64-gnu": { os: ["linux"], cpu: ["arm64"], libc: ["glibc"] },
  "win32-x64-msvc": { os: ["win32"], cpu: ["x64"] },
};

const root = join(__dirname, "..");
const main = JSON.parse(readFileSync(join(__dirname, "package.json"), "utf8"));
const version = main.version;

function fail(message) {
  process.stderr.write(`brush/pack.js: ${message}\n`);
  process.exit(1);
}

// One version for all.
const cargo = /^version\s*=\s*"([^"]+)"/m.exec(readFileSync(join(__dirname, "Cargo.toml"), "utf8"))?.[1];
if (cargo !== version) fail(`brush/Cargo.toml has ${cargo}, brush/package.json ${version}`);
const optional = main.optionalDependencies ?? {};
for (const name of Object.keys(targets)) {
  const dep = `@shima3/shljs-brush-${name}`;
  if (optional[dep] !== version) fail(`optionalDependencies has ${dep} ${optional[dep]}, not ${version}`);
}
if (Object.keys(optional).length !== Object.keys(targets).length) fail("optionalDependencies has a package that pack.js does not make");

function fresh(dir) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  // ShlJS's license, and the notices of brush and the crates.
  copyFileSync(join(root, "LICENSE"), join(dir, "LICENSE"));
  copyFileSync(join(__dirname, "THIRD-PARTY.md"), join(dir, "THIRD-PARTY.md"));
}

const [kind, ...rest] = process.argv.slice(2);
if (kind === "main" && rest.length === 1) {
  const dir = join(rest[0], "shljs-brush");
  fresh(dir);
  copyFileSync(join(__dirname, "package.json"), join(dir, "package.json"));
  copyFileSync(join(__dirname, "index.cjs"), join(dir, "index.cjs"));
  copyFileSync(join(__dirname, "README.md"), join(dir, "README.md"));
  console.log(dir);
} else if (targets[kind] && rest.length === 2) {
  const [lib, out] = rest;
  const dir = join(out, `shljs-brush-${kind}`);
  fresh(dir);
  copyFileSync(lib, join(dir, "shljs-brush.node"));
  const pkg = {
    name: `@shima3/shljs-brush-${kind}`,
    version,
    description: `The addon of @shima3/shljs-brush (brushroom of ShlJS) for ${kind}`,
    repository: main.repository,
    main: "shljs-brush.node",
    files: ["shljs-brush.node", "THIRD-PARTY.md"],
    ...targets[kind],
    publishConfig: { access: "public" },
    license: "MIT",
  };
  writeFileSync(join(dir, "package.json"), JSON.stringify(pkg, null, 2) + "\n");
  writeFileSync(join(dir, "README.md"), `# @shima3/shljs-brush-${kind}\n\nThe addon of [@shima3/shljs-brush](https://www.npmjs.com/package/@shima3/shljs-brush) built for ${kind}. Install @shima3/shljs-brush, not this: npm installs this package with it on ${kind}.\n`);
  console.log(dir);
} else {
  fail(`usage: node brush/pack.js main OUT | node brush/pack.js ${Object.keys(targets).join("|")} LIB OUT`);
}
