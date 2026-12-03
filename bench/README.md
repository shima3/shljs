# Benchmarks of ShlJS

ShlJS compared with ConJS (`conjs/` in shima3/conma), which has command lines of the same form (`$ cmd`, `>$`), from 2026-12-04 (docs/PLAN-ja.md 5.16).

## How to measure

```
bench/run.sh NAME [N [M]]
```

* It runs the same program in ShlJS (`node bin/shljs.js`) and in ConJS (`conjs/conjs`, on the wasm VM), and prints the time of each: user + sys, the least of 3 runs. For a program of plain JavaScript it also runs Node.js. The time of a command line includes its commands (`time` counts the children that were waited for).
* ConJS comes from a checkout of shima3/conma: `$CONMA`, or `../conma` next to this repository. Build it first: `vm/wasm/build.sh`, the Rust VM (`cargo build --release` in `vm`), and `conjs/conjs --prepare`. Without the Rust VM, ConJS translates the program on the wasm VM, and each start takes about 0.5 s more (run.sh says so).
* `N_ARG` in the program is replaced by the size: N for ShlJS and Node.js, M (N when it is not given) for ConJS, marked `*` when it differs. Without N, the size of each NAME in run.sh. The sizes follow shima3/conma docs/dev/CONTRIBUTING.md, Benchmarks: the fastest about one second, a slower one not over a minute.
* run.sh checks that ConJS prints what ShlJS prints at size M.

## Programs

The command lines are here, and ConJS reads them as they are:

| Name | What it measures | One step |
|---|---|---|
| startup | the time to start | `console.log("hi")` only (no size) |
| cmd | a command line of one external command | `$ true` |
| capture | the output of a command into a name | `$ echo ${i} >$ [line]`, then `line.length` |
| pipe | a pipe between two external commands | `$ seq 1 N \| wc -l` (one line of the pipe) |

The programs of plain JavaScript are ConJS's own (conjs/bench in shima3/conma: strings, dict, hof, json, exceptions, nbody_class; its README-ja.md says what each measures). run.sh reads them from the checkout; they are not copied here. ConJS's `tasks` is left out: it uses `spawn` and `join`, which only ConJS has.

## Results

2026-12-04, ShlJS 888513a (main) and ConJS 0839b003 (alpha of shima3/conma), Apple M2 (M2), Node.js v26.13.0. User + sys, the least of 3 runs (start included). The load average was about 2 to 3.8 while measuring. Every program printed the same in ShlJS and ConJS.

Command lines (the same size in both):

| Name | N | ShlJS | ConJS | ConJS / ShlJS | ShlJS, one step | ConJS, one step |
|---|---:|---:|---:|---:|---:|---:|
| startup | — | 0.110 s | 0.206 s | 1.9 | — | — |
| cmd | 700 | 1.107 s | 1.974 s | 1.8 | 1.4 ms | 2.5 ms |
| capture | 600 | 1.026 s | 2.032 s | 2.0 | 1.5 ms | 3.0 ms |
| pipe | 6,000,000 | 1.139 s | 1.784 s | 1.6 | — | — |

* "One step" leaves out the start: (time − startup) / N.
* pipe ran through the helper of job control (`npm run build-helper`), which joins external commands by OS pipes on macOS (docs/PLAN-ja.md 5.15). Without it (sockets, `SHLJS_JOB_HELPER=/nonexistent`), ShlJS took 1.094 s: the helper is one more process.
* Most of a step is starting the process: `/usr/bin/true` 700 times from a loop of `/bin/sh` takes 0.81 s on the same machine (1.2 ms a step), so ShlJS adds about 0.2 ms to each command line, and ConJS about 1.3 ms.

Plain JavaScript (ShlJS and Node.js at N, ConJS at M):

| Name | N | Node.js | ShlJS | M | ConJS * |
|---|---:|---:|---:|---:|---:|
| strings | 3,000,000 | 1.400 s | 1.439 s | 180,000 | 0.535 s |
| dict | 15,000,000 | 1.304 s | 1.170 s | 600,000 | 0.613 s |
| hof | 350,000 | 1.592 s | 1.533 s | 6,000 | 0.386 s |
| json | 200,000 | 1.327 s | 1.302 s | 4,500 | 0.458 s |
| exceptions | 2,000,000 | 0.985 s | 1.055 s | 1,200,000 | 0.567 s |
| nbody_class | 20,000,000 | 1.638 s | 1.663 s | 27,000 | 0.651 s |

* ShlJS runs the translated program in Node.js, so it takes about the time of Node.js: the differences, −10% to +7%, are about as large as the noise of these runs. How ConJS compares with Node.js is in conjs/bench/README-ja.md of shima3/conma.
