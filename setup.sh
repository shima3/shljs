#!/bin/sh
# Sets up a clone of ShlJS for development (docs/PLAN-ja.md 5.55):
#
#   sh setup.sh
#
# It needs Node.js 22.15 or later with npm, and stops only when they are
# not there. It runs npm ci, installs the addon of brushroom from npm, and
# builds the helper of job control with Rust's cargo when cargo is there;
# without cargo, or when the build fails, ShlJS goes on without job
# control. At the end it says what works and what to do next. The output of
# npm and of the build goes to setup.log.
#
# POSIX sh: macOS (bash 3.2 as sh), Linux (dash) and Git Bash on Windows.

cd "$(dirname "$0")" || exit 1
log=setup.log
: > "$log"

say() { printf '%s\n' "$*"; }
step() { printf '%s ... ' "$*"; }

# 1. Node.js and npm: the one thing it needs.
need_node() {
  say ""
  say "ShlJS needs Node.js 22.15 or later, with npm. $1"
  say "Install it from https://nodejs.org/en/download (or with nvm), open a new terminal, and run sh setup.sh again."
  exit 1
}
command -v node > /dev/null 2>&1 || need_node "There is no node command."
command -v npm > /dev/null 2>&1 || need_node "There is no npm command."
version=$(node -p 'process.versions.node' 2> /dev/null)
node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 15) ? 0 : 1)' \
  || need_node "This one is $version."
say "Node.js $version, npm $(npm -v)"

# 2. The packages of ShlJS (acorn). npm ci also builds the helper when cargo
# is in PATH.
step "npm ci"
if npm ci >> "$log" 2>&1; then
  say ok
else
  say failed
  say ""
  say "npm ci failed; the end of $log says why:"
  tail -n 15 "$log"
  exit 1
fi

# 3. The addon of brushroom, 0.1.5 or later: read leaves the rest of the
#    standard input to the next commands, and Ctrl-C ends the whole line.
step "installing the addon of brushroom from npm"
if npm install --no-save "@shima3/shljs-brush@^0.1.5" >> "$log" 2>&1; then say ok; else say "failed (see $log)"; fi

# 4. cargo: in PATH, or where rustup puts it.
cargo_dir=
if command -v cargo > /dev/null 2>&1; then
  cargo_dir=$(dirname "$(command -v cargo)")
elif [ -x "${CARGO_HOME:-$HOME/.cargo}/bin/cargo" ] || [ -x "${CARGO_HOME:-$HOME/.cargo}/bin/cargo.exe" ]; then
  cargo_dir=${CARGO_HOME:-$HOME/.cargo}/bin
  PATH=$cargo_dir:$PATH
  export PATH
fi

case $(node -p 'process.platform') in
  win32) windows=yes ;;
  *) windows= ;;
esac

if [ -n "$cargo_dir" ]; then
  say "cargo $(cargo -V 2> /dev/null | cut -d' ' -f2) ($cargo_dir)"
  if [ -z "$windows" ]; then
    step "building the helper of job control"
    if npm run build-helper >> "$log" 2>&1; then say ok; else say "failed (see $log)"; fi
  fi
fi

# 5. What works.
tmp=$(mktemp -d 2> /dev/null || mktemp -d -t shljs)
printf '%s\n' '$ echo ok' > "$tmp/a.shljs"
printf '%s\n' '$ brushroom echo ok' > "$tmp/b.shljs"
shljs_ok=$(node bin/shljs.js "$tmp/a.shljs" 2> /dev/null)
brush_ok=$(node bin/shljs.js "$tmp/b.shljs" 2> /dev/null)
# Whether the addon that ShlJS loads is too old for shljs --brush.
old=$(node -e '
  import("./src/brush.js").then(({ brushIsOld, loadBrush }) => {
    const brush = loadBrush();
    if (brush && brushIsOld(brush)) console.log("old");
  })' 2> /dev/null)
job_ok=$(node -e 'import("./src/helper.js").then((m) => console.log(m.findHelper() ? "yes" : ""))' 2> /dev/null)
rm -rf "$tmp"

say ""
if [ "$shljs_ok" = ok ]; then
  say "  ShlJS        works: node bin/shljs.js FILE (or no FILE for the interactive mode)"
else
  say "  ShlJS        does not work: node bin/shljs.js failed; see $log, and ask in an issue"
fi
if [ "$brush_ok" != ok ]; then
  say "  brushroom    does not work (see $log)"
elif [ -z "$old" ]; then
  say "  brushroom    works"
else
  say "  brushroom    works, but shljs --brush does not: the addon is too old for it"
fi
if [ -n "$windows" ]; then
  say "  job control  none on Windows"
elif [ -n "$job_ok" ]; then
  say "  job control  works"
else
  say "  job control  none: install cargo (https://rustup.rs), then run sh setup.sh again"
fi
say ""
if [ -n "$windows" ]; then
  say "Next: npm test runs the tests. To have the command shljs, npm install -g ."
else
  say "Next: npm test runs the tests. To have the command shljs, npm install -g . (it may need sudo)."
fi
say "More in docs/DEVELOPMENT.md."
[ "$shljs_ok" = ok ]
