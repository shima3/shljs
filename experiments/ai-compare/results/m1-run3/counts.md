# M1, run 3: counts (ShlJS after PLAN 5.36)

The ShlJS way only, tasks 1 to 3, to see what PLAN 5.36 changed (`> ${res}`
sends bytes to a writable stream, redirection files open without blocking,
`png:${tmp}` is one word, `f().catch(...)` alone no longer makes a function
async). N was not run again: it did not change, so the N numbers below are
those of stage 1 (results/m1-run2 and results/s5-run1).

macOS 26.5.2 (Darwin 25.5.0, Apple silicon), Node.js 26.13.1,
ImageMagick 7.1.2-36, Zip 3.0 and UnZip 6.00 (Apple's), `grep` = ugrep
7.8.4 (`/usr/bin/grep` of this macOS), as in run 2. Model: claude-opus-5-5
(Claude Code, a new general-purpose subagent for each trial, given only
the ShlJS prompt of README.md; each transcript shows only this model).
2026-12-08, 08:05 to 09:18 UTC (the hour between shljs-t2 and shljs-t3
was the coordinating session waiting, not a trial).

**ShlJS came from the commit, not from npm.** The repository at c801732
(main); `setup-trial.sh` with `SHLJS_FROM=checkout` made the package with
`npm pack` from a clean worktree and installed it, so each record has
`"shljs": "0.2.0"` (the version in package.json, the last published) and
`"shljs_from": "checkout c801732"`. The trial folders' `REFERENCE.md` is
docs/REFERENCE.md of c801732, which differs from run 2's (0.2.0). The
`.tgz` files are not kept here: the commit makes them again.

**The subagents got the repository's CLAUDE.md**, as in stage 1: the
coordinating session ran in a worktree of this repository (README.md says
to start it outside; over Remote Control that could not be done, and runs
1 and 2 also ran inside). The trial folders were outside the repository,
under `/Users/shima/ai-trials/m1-run3/`. All three subagents answered in
English this time.

All three trials passed the shown tests, and every hidden test passed
(13, 21 and 32 tests, shown and hidden together).

| Trial | Tokens | Tool uses | Time (s) | Failing runs of the shown tests | ShlJS-writing failures | Hidden failed | Hidden, ShlJS-writing | Tokens of ShlJS-writing failures | Lines + / - | Against the prompt | How it got round command lines | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| shljs-t1 | 74,790 | 5 | 35 | 0 | 0 | 0 | 0 | 0 | +35 / -3 | A data folder for a hand check in a `mktemp -d` folder | Not needed: `` $ magick ${`${src}[0]`} -auto-orient -thumbnail '128x128>' ${`png:${dest}`} 2> /dev/null `` | Edited with a `python3` replace script. Wrote `png:${dest}` inside a template literal (it did not try the bare word that PLAN 5.36 now takes). Left the `createServer((req, res) => { handle(...).catch(...) })` listener as it was: no warning now, so nothing to silence (run 2 rewrote it) |
| shljs-t2 | 75,701 | 9 | 37 | 1 (harness) | 0 | 0 | 0 | 0 | +29 / -0 | A check script in the scratchpad | Not needed: `$ zip -q -j -nw - ${paths} > ${res}`, then `res.end()` | The failing run: its Edit was refused (no Read before it), and it ran the tests on the unchanged app (404s). No FIFO, no reading of `node_modules`. Gives zip absolute paths (so no name is an option) and `-nw`; the client going away stops zip (REFERENCE.md section 6) |
| shljs-t3 | 81,464 | 16 | 196 | 1 (harness) | 0 | 0 | 0 | 0 | +25 / -0 | Check scripts in the scratchpad | Not needed: `$ env -C ${files} grep -n -H -F --line-buffered -e ${q} -- ${names} > ${res}`; exit status 1 taken as "nothing found" | The failing run: the same refused Edit. A `q` with a line break gets an empty 200 without running grep (it passed the hidden test that run 2's shljs-t3 and n-t3 failed). One of its own checks, under `node --test`, hung for 120 s and was stopped (it did not find why; the same steps as a plain script took 0.7 s): most of the time of this trial. Not ShlJS (M1 after S9's review, #111): the check asked `stopped(s, "grep", WORD)` of tests/lib.js, whose `processesWith(WORD)` also matched the AI's own shell command, which had WORD in its heredoc; the assertion failed after 3 s, the check had no `finally` for `s.stop()`, and `node --test` waited for the server. Run from a file on macOS, the same check passed 4 times in about 1 s, with no grep left Tried `timeout`, which macOS does not have |

Tokens, tool uses and time are from the result of the Agent tool (its
tool uses do not count the final hand-back). Failing runs marked
"harness" ran the tests after an Edit that Claude Code refused, so they
did not come from the code (as n-t2 and n-t3 of run 2). Lines are `diff`
against the code the trial started from (the skeleton, or the trial
before).

## Against stage 1

Tokens per task (ShlJS of run 3; ShlJS and N of runs 1 and 2):

| Task | Run 3 ShlJS | Run 2 ShlJS | Run 2 N | Run 1 (S5) ShlJS | Run 1 (S5) N | Run 3 ShlJS / run 2 N |
|---|---|---|---|---|---|---|
| 1 | 74,790 | 69,808 | 56,208 | 62,955 | 43,759 | 1.33 |
| 2 | 75,701 | 86,394 | 58,045 | 79,391 | 46,158 | 1.30 |
| 3 | 81,464 | 85,638 | 58,825 | 69,215 | 43,996 | 1.38 |
| Sum | 231,955 | 241,840 | 173,078 | 211,561 | 133,913 | 1.34 |

1. **Tokens.** ShlJS took 1.34 times N of run 2 (run 2: 1.40; run 1:
   1.58 against its own N). Task 2 fell most (86 k to 76 k, 19 tool uses
   to 9): no FIFO to make, no `node_modules` to read. Task 1 rose a
   little (70 k to 75 k) though it had fewer tool uses (10 to 5); a larger
   share of each trial is the same fixed cost (the prompt of Claude Code,
   CLAUDE.md, REFERENCE.md of about 43 KB read once), which no change of
   ShlJS takes away. That cost grew too: REFERENCE.md was 37,586 bytes in
   run 2 and 42,630 in run 3 (+13 %), from what PLAN 5.36 added to it
   (S9's review, shima3/shljs#111); its length counts when it is
   rewritten (PLAN 5.36, 5). One run per way is too few to tell 1.34 from
   1.40.
2. **Failing runs of the shown tests.** Run 3: 2, both from the refused
   Edit, none from the code. Run 2's ShlJS: 3 (shljs-t1 1, shljs-t2 2),
   all from writing ShlJS. Run 1's ShlJS (leaving out the Node.js 22
   runs): 0, with one ShlJS error found by `shljs --emit` before the tests.
3. **ShlJS-writing errors.** None in run 3: no syntax error, no refused
   word, no hang. Run 2 had three (a bare `png:${dst}`, a command line in
   a one-line arrow function, `> ${fifo}` blocking the event loop); run 1
   one (the bare `png:${tmp}`).
4. **Hidden failures.** None. Run 2's shljs-t3 and n-t3 failed one each
   (a search term with a line break); run 1 none. Run 3's shljs-t3
   passed it because the AI gives an empty 200 for a `q` with a line
   break without running grep, not from a change of ShlJS: do not count
   it as an effect of PLAN 5.36 (S9's review, #111).
5. **Workarounds.** None needed. Run 2 and run 1 made a FIFO for task 2
   and kept it for task 3 (run 2 also used `sh -c 'echo $$ && exec grep'`
   to learn grep's pid, to stop it); run 1 opened the FIFO without
   blocking, which did not work on macOS.
6. **Going against the prompt.** As in stage 1, the trials wrote hand
   checks outside DIR (the scratchpad of the session, or `mktemp -d`); the
   harness tells agents to. Unlike runs 1 and 2, no trial read ShlJS's
   source in `node_modules`. No trial used `child_process` or installed a
   package.

### The features of PLAN 5.36

- **`> ${res}`**: used in task 2 (zip) and task 3 (grep), each the first
  thing tried, from REFERENCE.md. It replaced run 2's FIFO and `sh -c`.
- **Stopping when the client goes away**: both rely on ShlJS stopping the
  command when `res` closes; both checked by hand that no zip or grep was
  left.
- **Opening redirection files without blocking**: not met; no FIFO.
- **`png:${tmp}` as one word**: not met. shljs-t1 wrote it inside a
  template literal from the start (as `` ${`${src}[0]`} `` too), so the
  change was neither tried nor needed.
- **No async warning for `f().catch(...)`**: met. The skeleton's
  `createServer` listener gave no warning, and no trial changed it; run 2's
  shljs-t1 rewrote it to silence the warning, and run 1's shljs-t3 moved
  code because of it.

## The scratchpad and the transcripts

As in stage 1: `*.transcript.jsonl` keep only the `user` and `assistant`
entries of the subagent's transcript, read from Claude Code's
`subagents/agent-*.jsonl` of this session, and were checked for e-mail
addresses and tokens (none). The `package.json` of each trial folder
names `file:../shljs-tK.shljs.tgz`, which is not kept.
