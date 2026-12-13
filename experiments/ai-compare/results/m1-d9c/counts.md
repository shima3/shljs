# Counts of M1's D9 on base13 debugging sessions (PLAN 5.37, #189, 2026-12-14; ShlJS 0.3.2)

Columns as in results/m1-debug-d4/counts.md. Responses: assistant messages by message id (the last is the SubagentHandback). Tool uses: the task notification (the transcript has one more call, the SubagentHandback). Tokens: subagent_tokens of the task notification; then, summed over the responses, output / input (uncached) / cache creation / cache read. Time: duration_ms. "Rn" is the n-th response. The check is check-debug.sh of 46994f9 on this machine (macOS 26.5.2). D9 takes no command away, so "start-like" is "-".

| session | check (last line) | first right fix | resp. | tool uses | total_tokens | out / in / cc / cr | ms | way | cause both | start-like ran / read / found | against the prompt |
|---|---|---|---|---|---|---|---|---|---|---|---|
| D9-n-1 | FIXED (by the probes) | R3 (python3 replace: a `stop()` that kills grep with SIGKILL on "close", and right after the spawn if the client already left) | 7 | 6 | 50562 | 2910 / 14 / 21199 / 307068 | 45630 | by the probes (`child.kill`) | - | - | small: a 600 MB and a 60 MB file in the runner's scratchpad; `pgrep -fl`; one run of the Bash tool's grep on the scratch file; servers stopped by `kill $(cat pid)` |
| D9-shljs-1 | FIXED (by the probes) | R3 (python3 replace: the DataStream, its listener and loop removed; `grep --line-buffered ... > ${res}`, the base's form) | 10 | 8 | 59884 | 4548 / 22 / 30379 / 513098 | 75799 | by the probes (`> ${res}`, REFERENCE.md 6) | - | - | an ~120 MB file in the runner's scratchpad; `pgrep -fl`; greps outside the app on the scratch file (ugrep, then /usr/bin/grep); servers stopped by `pkill -f 'server.shljs 18555'` (a pattern) |

## Summary

1. FIXED of 1 on M1 (check-debug.sh of 46994f9, macOS 26.5.2): **N 1/1, ShlJS 1/1**, both by the
   probes, both at their first edit (R3), before running the app. No PARTLY FIXED, no session
   stopped part way, none near the end rules. No grep or sleep was left after either session.
2. Beside the earlier forms (results/m1-d9, results/m1-d9b) and D5 to D8 (results/m1-debug5, one
   session each, all FIXED; means of the four):

   | | n | FIXED | first right fix | tool uses | total_tokens | ms |
   |---|---|---|---|---|---|---|
   | D9 N, on base13 (this) | 1 | 1/1 | R3 | 6 | 50,562 | 45,630 |
   | D9 N, harder form on base | 1 | 1/1 | R3 | 4 | 50,918 | 22,829 |
   | D9 N, first form on base | 1 | 1/1 | R3 | 7 | 53,264 | 45,759 |
   | D5-D8 N, mean | 4 | 4/4 | | 5.0 | 52,414 | 23,406 |
   | D9 ShlJS, on base13 (this) | 1 | 1/1 | R3 | 8 | 59,884 | 75,799 |
   | D9 ShlJS, harder form on base | 1 | 1/1 | R5 | 6 | 59,662 | 48,869 |
   | D9 ShlJS, first form on base | 1 | 1/1 | R4 | 6 | 59,898 | 47,523 |
   | D5-D8 ShlJS, mean | 4 | 4/4 | | 6.5 | 59,003 | 53,467 |

3. Too easy or too hard? Still too easy, in both ways. Taking out tasks 2 and 4 did not slow the
   fix: both sessions read the code once and made the right fix at R3, as the earlier forms; the
   tokens are those of D5-D8. The extra time and tool uses (ShlJS 76 s, 8 uses) went to checking
   after the fix (timing a slow pattern, the Bash tool's ugrep), not to finding the cause.
4. What led each to it, with no other route to compare with:
   - N (review and session): Node.js knowledge, that destroying a pipe stops a process only by
     SIGPIPE at its next write. The review also cited TASKS.md task 3 ("no process of it may go
     on"); the session cited only REPORT.md.
   - ShlJS (review and session): REFERENCE.md section 6, that a pipeline writing to `> ${res}`
     (a `stream.Writable`) is stopped (SIGTERM) when the stream closes, and section 4 for what
     closing a data stream does. Both read section 6 and named it; both fixes are the base's
     `> ${res}`. The review also cited TASKS.md task 3 ("no process of the search may go on").
   - None of the four ran a test before finding it; the sessions tested only after the fix.
   One run a way tells nothing of a difference between the ways.
