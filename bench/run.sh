#!/bin/bash
# bench/run.sh NAME [N [M]]: measure the benchmark NAME in ShlJS and in ConJS (2026-12-04; bench/README.md,
# docs/PLAN-ja.md 5.16). It prints the time of each: user + sys seconds, the least of 3 runs.
#
# NAME is a program of command lines here (bench/NAME.shljs: startup, cmd, capture, pipe), which ConJS also reads,
# or a program of plain JavaScript of ConJS's own benchmarks (conjs/bench/NAME.con.js in shima3/conma: strings, dict,
# hof, json, exceptions, nbody_class), which ShlJS and Node.js run as they are. The shima3/conma checkout is $CONMA,
# or ../conma next to this repository; ConJS there must be built: vm/wasm/build.sh, the Rust VM (cargo build
# --release in vm; without it ConJS translates on the wasm VM, about 0.5 s more at each start), conjs/conjs --prepare.
#
# N_ARG in the program is replaced by the size: N for ShlJS (and Node.js), M (N when it is not given) for ConJS, the
# slow column, marked * when M is not N (shima3/conma docs/dev/CONTRIBUTING.md, Benchmarks: the fastest about one
# second, a slower one not over a minute). Without N, the size of each NAME below (Apple M2, 2026-12-04). It also
# checks that ConJS prints what ShlJS prints at size M, and stops with status 1 when it does not. For a command line
# it also measures size 1 and prints one step: (time at N - time at 1) / (N - 1).
bench="$(cd "$(dirname "$0")"; pwd)"
root="${bench%/*}"
conma="${CONMA:-${root%/*}/conma}"
conjs="$conma/conjs/conjs"
name=$1 n=$2 m=${3:-$2}
if [ -z "$n" ]; then
  case "$name" in
    startup) n=1 m=1 ;;
    cmd) n=700 m=700 ;;
    capture) n=600 m=600 ;;
    pipe) n=6000000 m=6000000 ;;
    strings) n=3000000 m=180000 ;;
    dict) n=15000000 m=600000 ;;
    hof) n=350000 m=6000 ;;
    json) n=200000 m=4500 ;;
    exceptions) n=2000000 m=1200000 ;;
    nbody_class) n=20000000 m=27000 ;;
    *) echo "usage: bench/run.sh NAME [N [M]] (NAME: startup, cmd, capture, pipe, strings, dict, hof, json, exceptions, nbody_class)" >&2; exit 2 ;;
  esac
fi
if [ -f "$bench/$name.shljs" ]; then
  src="$bench/$name.shljs" js=
else
  src="$conma/conjs/bench/$name.con.js" js=1
  [ -f "$src" ] || { echo "run.sh: no bench/$name.shljs, nor $src (set CONMA to a checkout of shima3/conma)" >&2; exit 2; }
fi
[ -x "$conjs" ] || { echo "run.sh: no $conjs (set CONMA to a checkout of shima3/conma)" >&2; exit 2; }
[ -x "$conma/vm/target/release/conma" ] || echo "run.sh: no Rust VM in $conma/vm/target/release: ConJS translates on the wasm VM, which is slower" >&2
tmp="$(mktemp -d "${TMPDIR:-/tmp}/shljs-bench.XXXXXX")" || exit 1
trap 'rm -rf "$tmp"' EXIT
sed "s/N_ARG/$n/" "$src" > "$tmp/fast.shljs"
sed "s/N_ARG/$m/" "$src" > "$tmp/slow.shljs"
sed "s/N_ARG/$m/" "$src" > "$tmp/slow.con.js"
[ -n "$js" ] && cp "$tmp/fast.shljs" "$tmp/fast.mjs"
best() {  # command...: the least of 3 runs, in seconds of user + sys
  local b= t i
  for i in 1 2 3; do
    t=$( { TIMEFORMAT='%U %S'; time "$@" > /dev/null 2>&1; } 2>&1 | awk '{print $1 + $2}')
    if [ -z "$b" ] || awk "BEGIN{exit !($t < $b)}"; then b=$t; fi
  done
  echo "$b"
}
shljs() { node "$root/bin/shljs.js" "$@"; }
"$conjs" --prepare > /dev/null || exit 1
shljs "$tmp/slow.shljs" > "$tmp/shljs.out" 2>&1
"$conjs" "$tmp/slow.con.js" > "$tmp/conjs.out" 2>&1
# A run that printed otherwise (or failed) would put a wrong time in the table (M1's review of shima3/shljs#26).
cmp -s "$tmp/shljs.out" "$tmp/conjs.out" || { echo "ConJS prints otherwise than ShlJS:"; diff "$tmp/shljs.out" "$tmp/conjs.out"; exit 1; }
# For a command line, also the time at size 1, and one step from the two: ConJS spends a fixed time on a program with
# command lines, longer than its startup, which (time - startup) / N would count in each step (M1's review of #26).
step=
if [ -z "$js" ] && [ "$m" = "$n" ] && [ "$n" -gt 1 ] 2> /dev/null; then
  step=1
  sed "s/N_ARG/1/" "$src" > "$tmp/one.shljs"
  cp "$tmp/one.shljs" "$tmp/one.con.js"
fi
if [ "$m" = "$n" ]; then echo "== $name $n"; else echo "== $name $n (ConJS, marked *: $m)"; fi
if [ -n "$step" ]; then
  echo "time: user + sys, the least of 3 runs; one step = (time at $n - time at 1) / $((n - 1))"
else
  echo "time: user + sys, the least of 3 runs"
fi
row() {  # label time-at-N [time-at-1]
  if [ -n "$3" ]; then
    local ms
    ms=$(awk -v a="$2" -v b="$3" -v n="$n" 'BEGIN { t = (a - b) * 1000 / (n - 1); if (t < 0.1) printf "%.3f us", t * 1000; else printf "%.2f ms", t }')
    printf '%-10s %s s   at 1: %s s   one step: %s\n' "$1" "$2" "$3" "$ms"
  else
    printf '%-10s %s s\n' "$1" "$2"
  fi
}
[ -n "$js" ] && row "Node.js" "$(best node "$tmp/fast.mjs")"
row "ShlJS" "$(best shljs "$tmp/fast.shljs")" "${step:+$(best shljs "$tmp/one.shljs")}"
if [ "$m" = "$n" ]; then label="ConJS"; else label="ConJS *"; fi
row "$label" "$(best "$conjs" "$tmp/slow.con.js")" "${step:+$(best "$conjs" "$tmp/one.con.js")}"
