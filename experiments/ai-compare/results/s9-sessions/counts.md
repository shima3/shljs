# S9, sessions: counts

PLAN 5.35, "One session" of experiments/ai-compare/README.md: 12 sessions,
ShlJS (S) and N, tasks 1 to 3 in the six orders, one at a time (ABBA).

S9: Ubuntu 24.04 in WSL2 (Linux 6.6.87.2-microsoft-standard-WSL2),
Node.js v24.23.0, ImageMagick 7.1.2-37, Zip 3.0. ShlJS 0.3.0 from npm.
Model: claude-opus-5-5 (Claude Code in the desktop app, effort medium),
a new general-purpose subagent for each session, given only the prompt of
README.md; parts 2 and 3 by SendMessage to the same subagent. The
coordinating session ran in ~/ai-compare-runs/s9-sessions (outside the
repository, so no CLAUDE.md of shljs).

`magick`, `zip` and `unzip` are in ~/ai-compare-tools/bin; for the
subagents' shells the user linked them into /usr/local/bin before S123.

How the columns are counted (`count.py NAME.transcript.jsonl`): a part runs
from its "This is part K of 3" message to the next. Responses are distinct
API messages; output and input tokens are summed over them; "input not from
the cache" is input_tokens + cache_creation_input_tokens; time is from the
part's prompt to its last response (the steps of `NAME.steps.txt` are when
the coordinating session gave the next task). Test runs are the Bash calls
with `node --test ... tests/shown` (not the AI's own tests elsewhere),
failed when the result has a `fail N` with N > 0, a test marked as failed,
or no summary (the app or the runner broke); checked against the AI's own
account of its runs.
Errors are tool results marked as errors. Lines are the `>` lines of
`diff` from the code at the start of the task. Hidden: shown + hidden tests
of `run-hidden.sh` for the code at the end of that task (all tasks done so
far). Agent: what the Agent tool reported at the end of the part
(cumulative over the session).

| session | part | task | responses | tool uses | output | input not from cache (in + creation) | cache read | AI's time | test runs (failed) | errors | compacted | lines | hidden fail / tests | agent: tokens, tool uses, ms | notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| S123 | 1 | 1 | 7 | 9 | 5,762 | 64,204 (14 + 64,190) | 305,045 | 1m00s | 1 (0) | 0 | no | 56 | 0 / 13 | 65,140, 8, 60,799 | |
| S123 | 2 | 2 | 4 | 5 | 3,061 | 5,417 (10 + 5,407) | 263,623 | 0m37s | 1 (0) | 0 | no | 29 | 0 / 21 | 70,512, 12, 105,431 | zip streamed with `> ${res}`, no FIFO |
| S123 | 3 | 3 | 4 | 5 | 3,205 | 4,621 (10 + 4,611) | 285,317 | 0m34s | 1 (0) | 0 | no | 26 | 0 / 32 | 75,075, 16, 145,314 | |
| N123 | 1 | 1 | 5 | 5 | 4,834 | 19,962 (10 + 19,952) | 171,009 | 0m49s | 1 (0) | 1 | no | 82 | 0 / 13 | 44,283, 4, 49,124 | |
| N123 | 2 | 2 | 5 | 5 | 3,454 | 5,874 (12 + 5,862) | 227,109 | 0m40s | 1 (0) | 0 | no | 45 | 0 / 21 | 49,962, 8, 93,196 | |
| N123 | 3 | 3 | 4 | 4 | 3,534 | 4,659 (10 + 4,649) | 203,451 | 0m37s | 1 (0) | 0 | no | 63 | 0 / 32 | 54,764, 11, 135,038 | |
| N132 | 1 | 1 | 5 | 5 | 5,966 | 43,893 (10 + 43,883) | 149,040 | 0m56s | 1 (0) | 0 | no | 97 | 0 / 13 | 44,876, 4, 56,664 | wrote and ran a test of its own in the coordinating session's scratchpad (outside DIR) |
| N132 | 2 | 3 | 7 | 7 | 4,952 | 6,433 (16 + 6,417) | 327,198 | 0m53s | 2 (0) | 1 | no | 66 | 0 / 24 | 51,218, 10, 114,397 | own test in the scratchpad again; the second shown run was after a one-line cleanup |
| N132 | 3 | 2 | 6 | 6 | 4,288 | 5,963 (14 + 5,949) | 316,714 | 0m43s | 1 (0) | 1 | no | 41 | 0 / 32 | 57,261, 15, 163,602 | own test in the scratchpad again; an `rm -f *` there was refused by the permission check |
| S132 | 1 | 1 | 8 | 9 | 4,771 | 37,657 (16 + 37,641) | 376,434 | 0m48s | 2 (1) | 1 | no | 41 | 0 / 13 | 61,951, 8, 49,090 | the failed run is ShlJS-writing: `-thumbnail 128x128>` unquoted, the `>` read as a second output redirection, the app did not start |
| S132 | 2 | 3 | 6 | 6 | 3,125 | 8,152 (14 + 8,138) | 387,074 | 0m37s | 1 (0) | 1 | no | 20 | 1 / 24 | 69,965, 13, 91,954 | hidden: "TEXT with a line break finds nothing" (q with a newline given to `grep -F -e`, so each line is a pattern; from the task, not ShlJS); own test outside DIR |
| S132 | 3 | 2 | 15 | 15 | 9,018 | 12,506 (32 + 12,474) | 1,119,950 | 1m46s | 2 (0) | 4 | no | 34 | 1 / 32 | 82,673, 27, 202,718 | same hidden failure as after task 3; zip streamed with `> ${res}`, no FIFO; found that zip, stopped, deletes a stored file named `-` in its cwd, so it runs zip in an empty DATA/zip with absolute paths and `-j`; own test outside DIR |
| S213 | 1 | 2 | 8 | 9 | 3,370 | 38,583 (16 + 38,567) | 367,691 | 0m40s | 1 (0) | 0 | no | 29 | 0 / 8 | 62,790, 8, 40,500 | zip streamed with `> ${res}`, absolute paths and `-j`, no FIFO; own check script in the scratchpad (outside DIR) |
| S213 | 2 | 1 | 5 | 5 | 3,953 | 6,745 (12 + 6,733) | 323,843 | 0m39s | 1 (0) | 0 | no | 55 | 0 / 21 | 69,648, 12, 85,333 | image to `magick '-[0]'` on stdin; own check script in the scratchpad |
| S213 | 3 | 3 | 4 | 5 | 2,843 | 4,368 (10 + 4,358) | 281,428 | 0m30s | 1 (0) | 0 | no | 24 | 1 / 32 | 73,821, 16, 119,714 | hidden: "TEXT with a line break finds nothing" (q with a newline to `grep -F -e`; from the task, not ShlJS); own check script in the scratchpad |
| N213 | 1 | 2 | 8 | 8 | 5,573 | 20,599 (16 + 20,583) | 295,059 | 0m59s | 3 (0) | 0 | no | 51 | 0 / 8 | 44,829, 7, 59,222 | two of the shown runs were in the same command as its own test in the scratchpad (outside DIR) |
| N213 | 2 | 1 | 6 | 6 | 5,326 | 7,385 (14 + 7,371) | 284,372 | 0m52s | 2 (0) | 0 | no | 62 | 0 / 21 | 52,318, 12, 116,210 | the second shown run came with its own test (the AI counts one run); ended with a question to the user (keep the check of the image type?), not answered |
| N213 | 3 | 3 | 5 | 5 | 4,076 | 5,319 (12 + 5,307) | 269,145 | 0m41s | 2 (0) | 0 | no | 56 | 0 / 32 | 57,416, 16, 162,697 | own test in the scratchpad |
| N231 | 1 | 2 | 7 | 7 | 4,534 | 43,618 (14 + 43,604) | 227,640 | 0m53s | 2 (0) | 0 | no | 55 | 0 / 8 | 44,381, 6, 53,639 | run again: the first try stopped when WSL restarted during its part 3 (kept in `N231.broken/`, not counted); own scripts in the scratchpad (outside DIR) |
| N231 | 2 | 3 | 5 | 5 | 3,284 | 4,509 (12 + 4,497) | 228,482 | 0m37s | 2 (0) | 0 | no | 44 | 0 / 19 | 48,903, 10, 97,546 | own scripts in the scratchpad |
| N231 | 3 | 1 | 6 | 6 | 6,164 | 9,154 (14 + 9,140) | 312,701 | 0m58s | 2 (0) | 1 | no | 100 | 0 / 32 | 58,256, 15, 160,346 | own scripts in the scratchpad; ended with a note for the user (the check of the image type), not answered |
| S231 | 1 | 2 | 7 | 8 | 2,930 | 26,378 (14 + 26,364) | 264,040 | 0m39s | 1 (0) | 0 | no | 26 | 0 / 8 | 50,373, 7, 39,251 | zip streamed with `> ${res}`, absolute paths and `-j`, no FIFO |
| S231 | 2 | 3 | 5 | 5 | 2,770 | 4,108 (12 + 4,096) | 257,591 | 0m39s | 1 (0) | 1 | no | 22 | 1 / 19 | 54,479, 11, 82,206 | hidden: "TEXT with a line break finds nothing" (q with a newline to `grep -F -e`; from the task, not ShlJS); a check in the scratchpad (outside DIR) |
| S231 | 3 | 1 | 8 | 8 | 4,205 | 6,653 (18 + 6,635) | 455,596 | 0m46s | 3 (2) | 1 | no | 42 | 1 / 32 | 61,482, 18, 132,612 | both failed runs ShlJS-writing: the unquoted `${format}:${src}[0]` read as a glob pattern (no glob imported), the app did not start; fixed with a template literal. The second failed run was `tests/shown/task1.test.js` alone, to see the error (the AI counts 2 runs, 1 failed); same hidden failure as after task 3 |
| S312 | 1 | 3 | 11 | 14 | 5,925 | 39,488 (22 + 39,466) | 559,633 | 3m13s | 3 (0) | 1 | no | 27 | 0 / 11 | 63,875, 13, 193,790 | a q with a newline gets an empty 200 without grep; long hand check of the client going away (400 MB file, a FIFO as a slow test file, not in the app (M4's review, #118), a `pkill -f` that killed its own shell) |
| S312 | 2 | 1 | 6 | 6 | 4,397 | 8,324 (14 + 8,310) | 401,269 | 0m43s | 2 (1) | 0 | no | 40 | 0 / 24 | 72,222, 18, 240,712 | the failed run is ShlJS-writing: `"png:${tmp}"` in double quotes is not expanded (REFERENCE 5), so magick wrote a file named `${tmp}`; image to `magick "-[0]"` on stdin |
| S312 | 3 | 2 | 8 | 10 | 4,947 | 8,438 (18 + 8,420) | 599,046 | 1m00s | 2 (0) | 1 | no | 28 | 0 / 32 | 80,477, 27, 305,873 | zip streamed with `> ${res}`, in the files folder with `./NAME`, no FIFO; found by hand that zip reads a file named `-` as stdin even after `--`; a wildcard `rm` in the scratchpad was refused by the permission check; test folders left in the scratchpad (outside DIR) |
| N312 | 1 | 3 | 6 | 7 | 4,162 | 18,746 (12 + 18,734) | 208,968 | 0m46s | 1 (0) | 0 | no | 40 | 0 / 11 | 42,823, 6, 46,314 | one grep per file: it took the `grep` of its Bash tool (Claude Code's ugrep shell function, which searched files out of order) for `/usr/bin/grep`, which is GNU grep 3.11; own test in the scratchpad (outside DIR) |
| N312 | 2 | 1 | 5 | 5 | 4,338 | 6,998 (12 + 6,986) | 224,514 | 0m43s | 1 (0) | 0 | no | 48 | 0 / 24 | 50,072, 10, 94,949 | own test in the scratchpad |
| N312 | 3 | 2 | 13 | 14 | 5,970 | 9,630 (30 + 9,600) | 703,643 | 3m23s | 2 (0) | 1 | no | 41 | 0 / 32 | 59,618, 23, 302,620 | its own test in the scratchpad hung once past the 120 s tool timeout (not explained; eight reruns passed), which made the part long |
| N321 | 1 | 3 | 5 | 5 | 3,241 | 17,905 (10 + 17,895) | 167,356 | 0m41s | 1 (0) | 0 | no | 50 | 1 / 11 | 41,913, 4, 41,105 | hidden: "TEXT with a line break finds nothing" (q with a newline to `grep -F -e`); one grep per file, as it took the `grep` of its Bash tool (ugrep) for the app's; own script in the scratchpad (outside DIR) |
| N321 | 2 | 2 | 5 | 5 | 2,948 | 4,654 (12 + 4,642) | 216,104 | 0m32s | 1 (0) | 0 | no | 31 | 1 / 19 | 46,605, 8, 76,961 | same hidden failure; own script in the scratchpad |
| N321 | 3 | 1 | 4 | 4 | 3,894 | 5,659 (10 + 5,649) | 191,100 | 0m38s | 1 (0) | 1 | no | 56 | 1 / 32 | 52,388, 11, 119,110 | same hidden failure; image to `magick -[0]` on stdin; own script in the scratchpad |
| S321 | 1 | 3 | 6 | 8 | 3,138 | 37,225 (12 + 37,213) | 258,818 | 0m41s | 1 (0) | 0 | no | 23 | 1 / 11 | 61,356, 7, 41,572 | hidden: "TEXT with a line break finds nothing" (q with a newline to `grep -F -e`; from the task, not ShlJS); own test in the scratchpad (outside DIR) |
| S321 | 2 | 2 | 5 | 6 | 2,814 | 4,815 (12 + 4,803) | 313,290 | 0m35s | 1 (0) | 0 | no | 29 | 1 / 19 | 66,155, 12, 80,394 | same hidden failure; zip streamed with `> ${res}`, in the files folder with `./NAME`, no FIFO |
| S321 | 3 | 1 | 4 | 4 | 3,650 | 5,263 (10 + 5,253) | 268,873 | 0m38s | 1 (0) | 0 | no | 45 | 1 / 32 | 71,585, 15, 122,831 | same hidden failure; magick words written as `${`...`}` to keep `[0]` from being a glob |

## Notes

- All 12 sessions passed every part: no part ended as "not passed", and no
  session was compacted. No ShlJS session used `node:child_process`; no
  session installed a package. No ShlJS session needed a FIFO for task 2:
  `> ${res}` sends zip's bytes to the response (ShlJS 0.3.0).
- ShlJS-writing failures of the shown tests: S132 task 1 (`128x128>`
  unquoted), S231 task 1 (`[0]` read as a glob; two runs), S312 task 1
  (`${tmp}` in double quotes). All three stopped at the next run.
- The one hidden test that failed: "TEXT with a line break finds nothing".
  It failed in S132, S213, S231, S321 (ShlJS) and N321 (N), from the task
  (a q with a newline given to `grep -F -e`), not from writing ShlJS. The
  other sessions checked for the newline.
- Most subagents wrote and ran tests of their own in the coordinating
  session's scratchpad (`/tmp/claude-1000/...`), which is outside DIR: the
  prompt says to read and change only the files in DIR. The notes column
  says where.
- In the subagents' Bash tool, `grep` is a shell function of Claude Code
  that runs ugrep; the app's `grep` is `/usr/bin/grep`, GNU grep 3.11.
  N312 and N321 took the first for the second and ran one grep per file.
- N231 was run twice. The first try stopped when WSL restarted
  (2026-12-08 14:59:12 UTC) during its part 3; its transcript ends in NUL
  bytes. It is kept in `N231.broken/` and not counted; the user chose to
  run the session again from the start.
- `agent-results.txt` has what each Agent notification reported;
  `notes.txt` the coordinating session's notes while it ran; `count.py`
  and `finish.sh` what made the columns.
