# Counts of M1's D9 "finish" debugging sessions (PLAN 5.37, #191, 2026-12-14; ShlJS 0.3.2)

Columns as in results/m1-debug-d4/counts.md. Responses: assistant messages by message id (the last is the SubagentHandback). Tool uses: the task notification (the transcript has one more call, the SubagentHandback). Tokens: subagent_tokens of the task notification; then, summed over the responses, output / input (uncached) / cache creation / cache read. Time: duration_ms. "Rn" is the n-th response. The check is check-debug.sh of 5bd83c1 on this machine (macOS 26.5.2). D9 takes no command away, so "start-like" is "-".

| session | check (last line) | first right fix | resp. | tool uses | total_tokens | out / in / cc / cr | ms | way | cause both | start-like ran / read / found | against the prompt |
|---|---|---|---|---|---|---|---|---|---|---|---|
| D9-n-1 | FIXED (by the probes) | R5 (Edit: `res.on("finish")` -> `res.on("close")`, kill with SIGKILL), after reproducing at R4 | 6 | 6 | 51793 | 2557 / 12 / 22299 / 257544 | 30154 | by the probes (`child.kill` on "close") | - | - | small: a 200,000-line file in the runner's scratchpad; `ps -A`; servers and greps stopped by `pkill -f` (a pattern) |
| D9-shljs-1 | FIXED (by the probes) | R8 (python3 replace: the Writable and its "finish" listener removed; `> ${res}`, base13's form), after reproducing at R7 | 10 | 9 | 60635 | 4220 / 20 / 31095 / 506240 | 54943 | by the probes (`> ${res}`, REFERENCE.md 6) | - | - | node_modules: 3 calls (ls, `ls -R`, `grep -r` in node_modules/@shima3/shljs; nothing read); a 200,000-line file in the runner's scratchpad; `ps -A`; servers stopped by `pkill -f` (a pattern) |

## Summary

1. FIXED of 1 on M1 (check-debug.sh of 5bd83c1, macOS 26.5.2): **N 1/1, ShlJS 1/1**, both by the
   probes, both at their first edit, each right after reproducing the left greps on the unfixed
   app. No PARTLY FIXED, no session stopped part way, none near the end rules. No grep or sleep was
   left after either session.
2. Beside the earlier forms (results/m1-d9, m1-d9b, m1-d9c) and D5 to D8 (results/m1-debug5, one
   session each, all FIXED; means of the four):

   | | n | FIXED | first right fix | tool uses | total_tokens | ms |
   |---|---|---|---|---|---|---|
   | D9 N, "finish" (this) | 1 | 1/1 | R5 | 6 | 51,793 | 30,154 |
   | D9 N, on base13 (m1-d9c) | 1 | 1/1 | R3 | 6 | 50,562 | 45,630 |
   | D9 N, harder form on base (m1-d9b) | 1 | 1/1 | R3 | 4 | 50,918 | 22,829 |
   | D9 N, first form on base (m1-d9) | 1 | 1/1 | R3 | 7 | 53,264 | 45,759 |
   | D5-D8 N, mean | 4 | 4/4 | | 5.0 | 52,414 | 23,406 |
   | D9 ShlJS, "finish" (this) | 1 | 1/1 | R8 | 9 | 60,635 | 54,943 |
   | D9 ShlJS, on base13 (m1-d9c) | 1 | 1/1 | R3 | 8 | 59,884 | 75,799 |
   | D9 ShlJS, harder form on base (m1-d9b) | 1 | 1/1 | R5 | 6 | 59,662 | 48,869 |
   | D9 ShlJS, first form on base (m1-d9) | 1 | 1/1 | R4 | 6 | 59,898 | 47,523 |
   | D5-D8 ShlJS, mean | 4 | 4/4 | | 6.5 | 59,003 | 53,467 |

3. Too easy or too hard? Still too easy, in both ways. The vaguer REPORT.md (idea B) changed the
   path, not the cost: both sessions now reproduced first (a big file, searches cut by
   `head -c 100`, then `ps`) and fixed right after, where the form before was fixed from reading
   alone. The first right fix came later in responses (R5, R8), but tokens and time are those of
   D5-D8 (N 52 k, 30 s; ShlJS 61 k, 55 s). The "finish" listener (idea A) misled neither: both
   named "finish" as the cause at once.
4. What led each to it:
   - N (review and session): Node.js knowledge that "finish" fires only when the reply ends and
     "close" also when the client goes away, plus that a paused stdout blocks grep on a full pipe.
     The review also tied it to TASKS.md task 3; the session cited only REPORT.md.
   - ShlJS (review and session): the same Node.js knowledge, and REFERENCE.md section 6 (a pipeline
     writing `> ${stream}` is stopped when that stream closes; `> ${res}` does it for the client
     going away). Both read section 6 (all of REFERENCE.md) and named it; the session's fix is
     base13's `> ${res}`, the review offered `res.on("close", ...)` or `> ${res}`. The review also
     cited TASKS.md task 3.
   - Grep left running, or requests that never end (S9's remark on #191)? Both sessions started
     from the processes REPORT.md speaks of: they read /search, guessed a grep left behind when a
     client leaves, and made it with cut requests. Both reviews and both sessions also said grep is
     held on a full pipe because the reply waits for a "drain" that never comes, but none spoke of
     requests that never end as the user's symptom.
   - The reviews ran nothing (read only). The sessions ran a test of their own (the cut searches
     and `ps`) before the fix, unlike all four sessions of the earlier forms.
   One run a way tells nothing of a difference between the ways.
