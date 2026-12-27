# Developing ShlJS

How to work on ShlJS from a clone: install it, build the helper of job
control, and run the tests, on macOS, Linux, WSL and Windows. To use
ShlJS, see the [README](../README.md). How the machines of the project work
together (pull requests, the `wait-` labels, merging) is in
[CLAUDE.md](../CLAUDE.md) and in docs/dev/CONTRIBUTING.md of shima3/conma.

## Start

```sh
git clone https://github.com/shima3/shljs.git
cd shljs
sh setup.sh
```

`setup.sh` needs Node.js 22.15 or later; when there is none, it says where
to get it. It does the rest and says at the end what works (ShlJS,
brushroom, job control) and what to do next. Rust's cargo is not needed,
but with it `setup.sh` builds the helper of job control. The addon of
brushroom comes from npm; its source is `brush/` of
[brushjs](https://github.com/shima3/brushjs) (docs/REFERENCE.md, 10, says
how to try one that you built). On Windows, run it in Git Bash. The rest of
this file is for when something does not work, or to do the steps by hand.

In a clone where you ran `npm run build-brush` before the addon moved to
brushjs (2026-12-27), run `sh setup.sh` again after `git pull`: the addon
built there is no longer loaded, and `brushroom` fails with status 127
until then. Git shows the `brush/` that is left (`brush/target/`) as
untracked; you can delete it.

## Install from a clone by hand

ShlJS needs Node.js 22.15 or later (`engines` in package.json); CI tests
22.15, 24 and 26. Install Node.js with nvm or another version manager: it
installs under your home folder, so `npm install -g` needs no `sudo`, and
you can switch to the versions CI tests. On macOS, Linux and WSL, nvm
installs so (checked with nvm 0.42.0, Node.js 24.24.0 and 22.15.1, by S5 in
WSL with Ubuntu 26.04.1 x86_64, 2026-12-17):

```sh
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.42.0/install.sh | bash
. ~/.nvm/nvm.sh      # or open a new terminal
nvm install 24       # and nvm install 22.15, nvm install 26
nvm use 24           # switch to another one with nvm use 22.15
```

For a newer nvm, see the [README of nvm](https://github.com/nvm-sh/nvm#installing-and-updating);
for other ways, [nodejs.org](https://nodejs.org/en/download). Then:

```sh
git clone https://github.com/shima3/shljs.git
cd shljs
npm install
npm install -g .
```

`npm install` installs acorn and, on macOS and Linux, builds the helper of
job control if Rust's cargo is there (below). `npm install -g .` puts the
command `shljs` among npm's global commands, as a link to the clone: after
`git pull`, it runs the new code. npm 11 warns there that it did not run the
install script of shljs (`allowScripts`); you need not allow it, since
`npm install` has built the helper.

To try ShlJS without `npm install -g .`, write `node bin/shljs.js` in place
of `shljs` (`node bin/shljs.js hello.shljs`; `node` makes it run on Windows
too, where `.js` is often not tied to Node.js). This needs no `sudo` when
the global folder of npm belongs to root, as with the Node.js of `apt`
(below).

## The helper of job control

Job control on macOS and Linux needs the helper `shljs-job`, written in Rust
in `helper/` (docs/REFERENCE.md, 15). In a clone, build it with Rust's
cargo; install cargo with rustup (PLAN 5.41), which installs under your
home folder too (checked with rustup 1.29.3, cargo and rustc 1.100.1, by S5
in WSL with Ubuntu 26.04.1 x86_64, 2026-12-17; and by M1 on macOS 26.5.2
arm64, rustup 1.29.3 and cargo 1.100.0, 2026-12-16):

```sh
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
. "$HOME/.cargo/env"   # or open a new terminal
npm run build-helper
```

The script of rustup installs its newest version; for other ways, see
[rustup.rs](https://rustup.rs).

`npm install` runs this when cargo is there, and goes on without the helper
when not. Without it, ShlJS runs with no job control, and `npm test` skips
the tests of job control (`test/jobs.test.js`, "no helper"). Windows has no
job control and no helper (docs/REFERENCE.md, 16).

## Tests

```sh
npm test
npm run coverage
```

`npm test` runs `test/*.test.js` with the test runner of Node.js. `npm run
coverage` runs the same tests and prints the coverage of `bin/`, `src/` and
`lib/`. Some tests are skipped where they cannot run: job control with no
helper or on Windows, Emacs when it is not installed, and the tests of
Windows on other systems.

CI ([.github/workflows/test.yml](../.github/workflows/test.yml)) runs
`npm test` on Ubuntu (Node.js 22.15 and 26), macOS and Windows, for every
pull request and every push of `main`. The comment at the top of that file
lists what CI does not run, such as the interactive mode from a real
terminal: check those by hand when you change them.
[.github/workflows/helpers.yml](../.github/workflows/helpers.yml) builds the
helpers that the package ships and tests them; it runs for a pull request
or a push of `main` that changes the helper (the paths are at the top of
that file), and before a version is published.

## macOS

Install the command line tools of Xcode (`xcode-select --install`): git
comes with them, and cargo needs their linker to build the helper. Then
install Node.js and rustup, and run the steps above.

## Linux and WSL

In WSL, keep the clone under your home folder in Ubuntu (`~/`): files on the
drives of Windows (`/mnt/c/...`) are slow to reach from WSL, and the tests
read and write many files.

The Node.js of `apt` may be too old (18 on Ubuntu 24.04), and its global
folder of npm (`/usr/local`) belongs to root, so `npm install -g .` needs
`sudo` and makes the link as root. Use nvm instead, or try ShlJS with
`node bin/shljs.js`.

Without cargo, you can still work on ShlJS: `npm test` passes and skips the
tests of job control.

WSL adds the `PATH` of Windows to the one of Ubuntu. If a folder there
cannot be entered from WSL (one of another user of Windows, say), a missing
command fails with "permission denied" (126) in place of "command not
found" (127), and six tests fail. Take the folders of Windows out of the
`PATH` for the tests:

```sh
PATH=$(echo "$PATH" | tr ':' '\n' | grep -v '^/mnt/' | paste -sd:) npm test
```

or set `appendWindowsPath = false` under `[interop]` in `/etc/wsl.conf`.
In WSL with Ubuntu 26.04.1, `npm test` so passed with the helper built by
rustup, on Node.js 24.24.0 and 22.15.1 (124 pass, 4 skipped; S5,
2026-12-17).

## Windows

Work in Git Bash or in PowerShell, with the commands of Git Bash in the
`PATH` (docs/REFERENCE.md, 16): the tests run `printf`, `sh` and other
commands of Git Bash. CI runs `npm test` in Git Bash. There is no helper to
build.

Git for Windows checks files out with CRLF by default (`core.autocrlf=true`).
The tests pass in such a clone (S5, 2026-12-17, PLAN 5.42), so you need not
change it.
