#!/bin/sh
# Sets up a clone of ShlJS for development (docs/PLAN-ja.md 5.55):
#
#   sh setup.sh
#
# It needs Node.js 22.15 or later with npm, and stops only when they are
# not there. It runs npm ci, then builds the helper of job control and the
# addon of brushroom with Rust's cargo when cargo is there; without cargo,
# or when a build fails, brushroom gets the addon from npm and ShlJS goes
# on without job control. At the end it says what works and what to do
# next. The output of the builds goes to setup.log.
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

# 3. cargo: in PATH, or where rustup puts it.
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

helper=
brush=
if [ -n "$cargo_dir" ]; then
  say "cargo $(cargo -V 2> /dev/null | cut -d' ' -f2) ($cargo_dir)"
  if [ -z "$windows" ]; then
    step "building the helper of job control"
    if npm run build-helper >> "$log" 2>&1; then say ok; helper=built; else say "failed (see $log)"; fi
  fi
  step "building the addon of brushroom (a few minutes the first time)"
  if npm run build-brush >> "$log" 2>&1; then say ok; brush=built; else say "failed (see $log)"; fi
fi
if [ -z "$brush" ]; then
  step "installing the addon of brushroom from npm"
  if npm install --no-save @shima3/shljs-brush >> "$log" 2>&1; then say ok; brush=npm; else say "failed (see $log)"; fi
fi

# 4. What works.
tmp=$(mktemp -d 2> /dev/null || mktemp -d -t shljs)
printf '%s\n' '$ echo ok' > "$tmp/a.shljs"
printf '%s\n' '$ brushroom echo ok' > "$tmp/b.shljs"
shljs_ok=$(node bin/shljs.js "$tmp/a.shljs" 2> /dev/null)
brush_ok=$(node bin/shljs.js "$tmp/b.shljs" 2> /dev/null)
# The addon that ShlJS loads: "built" or "npm", and " old" when it is too old
# for shljs --brush.
addon=$(node -e '
  process.report.excludeNetwork = true;
  import("./src/brush.js").then(({ brushIsOld, loadBrush }) => {
    const brush = loadBrush();
    if (!brush) return;
    const built = process.report.getReport().sharedObjects.some((f) => /[\\/]target[\\/]release[\\/](lib)?shljs_brush\./.test(f));
    console.log((built ? "built" : "npm") + (brushIsOld(brush) ? " old" : ""));
  })' 2> /dev/null)
job_ok=$(node -e 'import("./src/helper.js").then((m) => console.log(m.findHelper() ? "yes" : ""))' 2> /dev/null)
rm -rf "$tmp"

say ""
if [ "$shljs_ok" = ok ]; then
  say "  ShlJS        works: node bin/shljs.js FILE (or no FILE for the interactive mode)"
else
  say "  ShlJS        does not work: node bin/shljs.js failed; see $log, and ask in an issue"
fi
if [ -n "$cargo_dir" ]; then
  latest="see $log for why the build failed"
else
  latest="to build the latest, install cargo (https://rustup.rs), then run sh setup.sh again"
fi
case $addon in
  built*) from="the addon built from brush/" ;;
  *) from="the addon from npm" ;;
esac
if [ "$brush_ok" != ok ]; then
  say "  brushroom    does not work (see $log)"
elif [ "$addon" = built ]; then
  say "  brushroom    works ($from)"
else
  say "  brushroom    works ($from; $latest)"
  case $addon in
    *old) say "               but shljs --brush does not: this addon is too old for it" ;;
  esac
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
