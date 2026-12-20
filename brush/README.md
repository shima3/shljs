# @shima3/shljs-brush

The addon of `brushroom` in [ShlJS](https://github.com/shima3/shljs): [brush](https://github.com/reubeno/brush), a bash-compatible shell written in Rust, in a Node.js addon. With it, `$ brushroom cmd ...` runs bash text in one shell that keeps its state between calls, in the process of ShlJS, and `brush.NAME` reads and writes its variables (docs/REFERENCE.md, section 10).

ShlJS does not install this package. Install it in the same place as ShlJS:

```bash
npm install @shima3/shljs @shima3/shljs-brush
```

or, with ShlJS installed with `-g`:

```bash
npm install -g @shima3/shljs-brush
```

npm installs the addon for the machine from one of these packages: `@shima3/shljs-brush-darwin-arm64`, `-linux-x64-gnu` and `-linux-arm64-gnu` (glibc 2.35 or later), and `-win32-x64-msvc`. On other machines, build the addon in the clone of ShlJS with `npm run build-brush` (cargo).

The licenses of brush and of the crates in the addon are in THIRD-PARTY.md.

## Making the packages (for the developers of ShlJS)

The source is `brush/` in the repository of ShlJS (docs/PLAN-ja.md 5.54, stage 4).

1. Give one version to `brush/package.json` (`version` and the four `optionalDependencies`) and to `brush/Cargo.toml`. `brush/pack.js` stops when they differ.
2. When `brush/Cargo.lock` changes, write `brush/THIRD-PARTY.md` again with `node brush/third-party.js` (cargo).
3. Run the workflow `brush-release` (Actions, Run workflow, on `main`). It builds the addon on the four OSes, makes the five packages with `brush/pack.js` and `npm pack`, installs them with ShlJS on each OS and runs a `brushroom` there. The artifact `brush-packages` has the five `.tgz` files.
4. The user publishes them, from the folder of the downloaded artifact: first the four packages of the OSes, then `@shima3/shljs-brush`.

   ```bash
   for f in shima3-shljs-brush-*-*.tgz; do npm publish "$f"; done
   ```

   ```bash
   npm publish shima3-shljs-brush-0.1.0.tgz
   ```
