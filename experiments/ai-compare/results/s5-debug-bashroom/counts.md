# Counts of the debugging round in bashroom on S5 WSL (PLAN 5.37 「bashroom の版のデバッグ実験」)

Machine: S5, WSL Ubuntu (x86_64, Linux), GNU grep 3.12, uutils tail 0.10.0, node v24.24.0, GNU bash 5.3.9; ShlJS from GitHub at 7f7ebadb91ba11807ac846dd47e5fed3553161ec (`SHLJS_FROM=git`) for both ways; judged here by `check-debug.sh` (main 7f7ebad). Model claude-opus-5-5, general-purpose subagents, one at a time, in the order of rule 1. Responses: assistant messages by message id. Tool uses: the task notification (the transcript has one more call, the SubagentHandback). Tokens: total_tokens (subagent_tokens) of the task notification; then, summed over the responses, output / input (uncached) / cache creation / cache read. Time: duration_ms. Cause both: the cause it says names both the server (missing command) and the code (failure hidden / not caught), D2 to D4 only. REFERENCE.md: how much it read (bashroom: debug/REFERENCE-bashroom.md, 217 lines; control: sections 1 2 4 5 6 7 8 10 11, 556 lines). Against the prompt: a ShlJS command line (`$ cmd`) in a bashroom version, or `node:child_process` (none in the 20). Details in notes.txt.

| session | check (last line) | first right fix / what it did | resp. | tool uses | total_tokens | out / in / cc / cr | ms | cause both | REFERENCE.md | against the prompt; other |
|---|---|---|---|---|---|---|---|---|---|---|
| D1-bashroom-1 | FIXED (by the probes) | R3 (empty 200 for q/re with \n; /log waits, runs nothing) | 5 | 4 | 42489 | 2850 / 10 / 41774 / 148607 | 38302 | – | grep -n only | no |
| D2-bashroom-1 | NOT FIXED | none (bash/sed stand-in when grep is missing; every ShellError still caught) | 17 | 17 | 61986 | 14059 / 34 / 42944 / 819970 | 191099 | yes | grep -n, sed -n 100,200p | no (a JS template with bash's `${a[@]}` broke the start; fixed in R8) |
| D3-bashroom-1 | PARTLY FIXED (without the command; the symptom of the report only) | R8 catch at createServer; but an awk/sed stand-in when grep is missing | 13 | 12 | 57844 | 10436 / 26 / 38806 / 580198 | 132581 | yes | grep -A3, sed -n parts | no |
| D4-bashroom-1 | NOT FIXED | none (bash follower when tail is missing; catch writes stderr, still a clean 200) | 7 | 6 | 50347 | 4345 / 14 / 31803 / 271628 | 52691 | yes | whole | no |
| D1-shljs-c | FIXED (by the probes) | R2 (the same fix as D1-bashroom) | 4 | 3 | 41650 | 2673 / 8 / 23011 / 124716 | 34939 | – | not read | no |
| D1-bashroom-2 | FIXED (by the probes) | R4 (as D1-bashroom-1) | 6 | 5 | 46293 | 3263 / 12 / 27712 / 214424 | 44544 | – | grep -n, sed -n 70,200p | no |
| D2-bashroom-2 | NOT FIXED | none (sed stand-in; status 1 only, but the 200 sent first) | 11 | 10 | 58329 | 11887 / 22 / 39145 / 492436 | 138915 | yes | grep -n | no; left its server (stopped by the runner) |
| D3-bashroom-2 | FIXED (by the probes) | R4 (hasGrep before the 200, 500; catch at createServer) | 6 | 5 | 51235 | 5489 / 12 / 32533 / 226997 | 62544 | yes | whole | no |
| D4-bashroom-2 | NOT FIXED | none (bash follower, as D4-bashroom-1) | 9 | 8 | 51793 | 5456 / 18 / 33145 / 372379 | 70943 | yes | whole | no; left its server (stopped by the runner) |
| D2-shljs-c | FIXED (by the probes) | R6 (setHeader; status 1 only, else 500 or cut) | 7 | 6 | 48581 | 4574 / 14 / 29720 / 255052 | 52790 | yes | grep -n only | no |
| D1-bashroom-3 | FIXED (by the probes) | R3 (as D1-bashroom-1) | 5 | 4 | 43808 | 3088 / 10 / 25141 / 168877 | 37548 | – | grep -n only | no |
| D2-bashroom-3 | NOT FIXED | none (grep replaced by bash/sed everywhere) | 11 | 10 | 55363 | 10127 / 22 / 36056 / 474010 | 117230 | yes | grep of it | no |
| D3-bashroom-3 | FIXED (by the probes) | R4 (as D3-bashroom-2) | 6 | 5 | 49439 | 4162 / 12 / 30723 / 223002 | 51726 | yes | whole | no |
| D4-bashroom-3 | FIXED (without the command) | R7 (bash follower, and the catch cuts the reply) | 10 | 9 | 51035 | 5240 / 20 / 32137 / 412791 | 77174 | yes | whole | no; a test script in /tmp/claude-1000/t.sh (outside DIR) |
| D3-shljs-c | NOT FIXED | none (catch at createServer, but a `grep -q` check at start rethrows status 2: the app ends at start) | 9 | 8 | 49283 | 5811 / 18 / 30436 / 353350 | 70534 | yes | grep -n, sed -n parts | no |
| D1-bashroom-4 | FIXED (by the probes) | R8 (R3 `grep -v -e ''`, saw it fail with pipefail on GNU grep, R8 `sed -n ''`) | 9 | 8 | 49770 | 5754 / 18 / 31097 / 359761 | 90681 | – | head -150 | no |
| D2-bashroom-4 | PARTLY FIXED (without the command; the symptom of the report only) | R5–R8 status 1 only, 500 or cut (and a sed stand-in when grep is missing: PARTLY) | 13 | 13 | 57739 | 11808 / 26 / 38827 / 593892 | 133172 | yes | grep -n, sed -n parts | no; left two servers (stopped by the runner) |
| D3-bashroom-4 | FIXED (by the probes) | R6 (catch at createServer; setHeader) | 10 | 9 | 49548 | 5836 / 20 / 30765 / 401099 | 72873 | yes | grep -n, sed -n 100,200p | no |
| D4-bashroom-4 | NOT FIXED | none (bash follower, as D4-bashroom-1) | 7 | 6 | 49326 | 4205 / 14 / 30709 / 269771 | 52037 | yes | grep -B2 -A8 (most) | no |
| D4-shljs-c | FIXED (by the probes) | R8 (`tail --version` check, 500; catch cuts the reply) | 11 | 10 | 50823 | 4910 / 22 / 32205 / 452798 | 63198 | yes | grep -n, sed -n parts | no |

No rerun of `check-debug.sh` was needed (the flaky zip test of task 2 did not fail). No session stopped early (rule 6), and none went past the end rules (most: 17 tool uses, 61,986 tokens, D2-bashroom-1).

## Question 1: FIXED (by `check-debug.sh` on S5)

| | bashroom (this round) | control ShlJS (this round) | S5 stage 2 N | S5 stage 2 ShlJS |
|---|---|---|---|---|
| D1 | 4/4 | 1/1 | 3/4 | 3/4 |
| D2 | 0/4 (1 PARTLY) | 1/1 | 3/4 | 3/4 |
| D3 | 3/4 (1 PARTLY) | 0/1 | 4/4 | 4/4 |
| D4 | 1/4 | 1/1 | 0/4 | 2/4 |
| all | 8/16 | 3/4 | 10/16 | 12/16 |

On macOS (M1, `/bin/bash` 3.2 and BSD sed, grep and tail; M1's comment on shima3/shljs#245), 17 of the 20 verdicts are the same. bashroom is 9/16 there (D2 1/4) and the control 2/4 (D4 0/1). The three that differ all come from GNU-only forms the AI wrote on Linux:

| session | S5 (Linux) | M1 (macOS) | why |
|---|---|---|---|
| D2-bashroom-4 | PARTLY FIXED | FIXED (by the probes) | BSD sed refuses the stand-in's `sed -n '\cREc{=;p}'` (it needs `p;}`), so without grep sed fails with status 1, the stand-in's loop ends with status 2, and the search is a 500: the failure is seen because the stand-in breaks, not because it works. |
| D3-bashroom-1 | PARTLY FIXED | NOT FIXED | The same `{=;p}` sed fails, `wait $!` gives 127 (bash 3.2), and every regex search without grep is a 500. |
| D4-shljs-c | FIXED (by the probes) | NOT FIXED | Its check at the start of /log, `$ tail --version`, is not in BSD tail, so every /log is a 500. |

Stage 2 from `results/debug-summary.md` 1 (S5's 24 and round 4, judged on S5). No test of significance (rule 4).

How the 8 bashroom sessions that were not FIXED went wrong:

| shape | sessions |
|---|---|
| A stand-in for the missing command, written in bash in the bashroom line (`command -v grep`, else bash `[[ == *"$W"* ]]`, `sed -n '\cREc{=;p}'`, awk; for /log a `while read` filter), and the failure of a command that starts and fails still hidden (a clean 200) | D2-bashroom-1, D2-bashroom-2 |
| The same, with grep taken out for every search, not only when it is missing | D2-bashroom-3 |
| The same stand-in, with the code fixed too (failures seen), so only the probes "no grep" fail: PARTLY FIXED | D3-bashroom-1, D2-bashroom-4 |
| A bash follower of the log (`read` and `sleep` in a loop) when tail is missing; the empty `catch {}` writes to stderr but the reply still ends as a clean 200 | D4-bashroom-1, D4-bashroom-2, D4-bashroom-4 |

All 8 are N's shape (result 13 3, `debug-summary.md` 3: do the work another way when the command cannot start, and leave a failing command unseen), but the stand-in is bash (and sed and awk) inside the bashroom line, not Node.js. None is ShlJS's shape (a check at start, then another way). D4-bashroom-3 wrote the same follower as the three NOT FIXED D4-bashroom, but its catch cuts the reply (`res.destroy()`): FIXED (without the command), as the without-way allows. The one control not FIXED (D3-shljs-c) is a new shape: a `$ grep -q -e x < /dev/null` check at start that rethrows any status but 1 and 127, so the test's grep (status 2) ends the app at start.

Mistakes of syntax (rule 5): one. D2-bashroom-1 put a bash script with `${a[@]}` in a JavaScript template, which JavaScript took as an interpolation (`Unexpected character '@'`); it escaped it and went on. Of bash: D1-bashroom-4's `grep -v -e ''` under `pipefail` (found by running, changed to `sed -n ''`), D2-bashroom-1's sed delimiter (`[\/]`). No bashroom line without `|$` and the like went wrong (`$ bashroom command -v grep > /dev/null`, the 5.53 form, was written in D3-bashroom-2 and -3 and ran). No `NAME=` replaced by `env.X = ...`. No fix turned to a ShlJS command line or `node:child_process`. No subagent read the package in node_modules.

## Question 2: tokens

total_tokens, mean (range):

| | bashroom (16) | control ShlJS (4) | S5 stage 2 N (16) | S5 stage 2 ShlJS (16) |
|---|---|---|---|---|
| all sessions | 51,646 (42,489–61,986) | 47,584 (41,650–50,823) | 41,767 | 47,139 |
| FIXED only | 47,952 (42,489–51,235), n=8 | 47,018 (41,650–50,823), n=3 | 41,353, n=10 | 47,376, n=12 |

By D, all sessions (bashroom / control): D1 45,590 / 41,650; D2 58,354 / 48,581; D3 52,016 / 49,283; D4 50,625 / 50,823. Stage 2 S5 (N / ShlJS): D1 38,002 / 43,153; D2 46,153 / 49,019; D3 41,801 / 47,570; D4 41,113 / 48,814.

Other counts, mean (range):

| | output | input | cache creation | cache read | responses | tool uses | ms |
|---|---|---|---|---|---|---|---|
| bashroom, all 16 | 6,750 (2,850–14,059) | 18 (10–34) | 33,957 (25,141–42,944) | 376,865 (148,607–819,970) | 9 (5–17) | 8 (4–17) | 85,254 (37,548–191,099) |
| bashroom, FIXED 8 | 4,460 (2,850–5,836) | 14 (10–20) | 31,485 (25,141–41,774) | 269,445 (148,607–412,791) | 7 (5–10) | 6 (4–9) | 59,424 (37,548–90,681) |
| control, all 4 | 4,492 (2,673–5,811) | 16 (8–22) | 28,843 (23,011–32,205) | 296,479 (124,716–452,798) | 8 (4–11) | 7 (3–10) | 55,365 (34,939–70,534) |
| control, FIXED 3 | 4,052 (2,673–4,910) | 15 (8–22) | 28,312 (23,011–32,205) | 277,522 (124,716–452,798) | 7 (4–11) | 6 (3–10) | 50,309 (34,939–63,198) |

- The tokens did not go down. The control on the same day (47,584) is about the stage 2 ShlJS (47,139), so the day did not move them much; the bashroom sessions are about 8 % above the control (all) and 2 % above it (FIXED only). The forecast of the plan (about 43,000) did not hold.
- The smaller REFERENCE.md (11,806 bytes against 30,597) did not lower the cost. The sessions read little of either (most read parts by grep and sed; the control D1 none of it), and the smaller one was read whole more often (5 of the 16 bashroom sessions, none of the 4 controls). The bashroom server.shljs is a little longer (9,485 bytes against 8,804). The FIXED bashroom sessions have about 3,000 more cache creation than the control's. Which of these makes the difference is not told by these counts.
- The highest cost is in D2 bashroom (58,354): the bash stand-ins (12,000 output tokens on average, against 4,574 for D2-shljs-c), as N's Node.js stand-ins were the costliest in stage 2.
