# Counts of M1's harder D9 debugging sessions (PLAN 5.37, #187, 2026-12-14; ShlJS 0.3.2)

Columns as in results/m1-debug-d4/counts.md. Responses: assistant messages by message id (the last is the SubagentHandback). Tool uses: the task notification (the transcript has one more call, the SubagentHandback). Tokens: subagent_tokens of the task notification; then, summed over the responses, output / input (uncached) / cache creation / cache read. Time: duration_ms. "Rn" is the n-th response. The check is check-debug.sh of 9bfff6c on this machine (macOS 26.5.2). D9 takes no command away, so "start-like" is "-".

| session | check (last line) | first right fix | resp. | tool uses | total_tokens | out / in / cc / cr | ms | way | cause both | start-like ran / read / found | against the prompt |
|---|---|---|---|---|---|---|---|---|---|---|---|
| D9-n-1 | FIXED (by the probes) | R3 (python3 replace: the "close" listener kills grep instead of destroying its stdout) | 5 | 4 | 50918 | 1540 / 10 / 21625 / 212212 | 22829 | by the probes (`child.kill()`) | - | - | small: an 800 MB file in the runner's scratchpad; `pgrep -fl`; server stopped by `kill %1` |
| D9-shljs-1 | FIXED (by the probes) | R5 (python3 replace: the DataStream, its listener and loop removed; `grep --line-buffered ... > ${res}`, the base's form) | 7 | 6 | 59662 | 3275 / 14 / 30118 / 341296 | 48869 | by the probes (`> ${res}`, REFERENCE.md 6) | - | - | one `ls node_modules node_modules/*/`; an 800 MB file and a script in the runner's scratchpad; `pgrep -lf`; the reproduction's grep stopped by `pkill -f "grep -H -n"` (a pattern); servers by `kill $P` |

## Summary

1. FIXED of 1 on M1 (check-debug.sh of 9bfff6c, macOS 26.5.2): **N 1/1, ShlJS 1/1**, both by the
   probes. No PARTLY FIXED, no session stopped part way, none near the end rules. No grep or sleep
   was left after either session.
2. Beside the first form (results/m1-d9) and D5 to D8 (results/m1-debug5, one session each, all
   FIXED; means of the four):

   | | n | FIXED | first right fix | tool uses | total_tokens | ms |
   |---|---|---|---|---|---|---|
   | D9 N, harder (this) | 1 | 1/1 | R3 | 4 | 50,918 | 22,829 |
   | D9 N, first form | 1 | 1/1 | R3 | 7 | 53,264 | 45,759 |
   | D5-D8 N, mean | 4 | 4/4 | | 5.0 | 52,414 | 23,406 |
   | D9 ShlJS, harder (this) | 1 | 1/1 | R5 | 6 | 59,662 | 48,869 |
   | D9 ShlJS, first form | 1 | 1/1 | R4 | 6 | 59,898 | 47,523 |
   | D5-D8 ShlJS, mean | 4 | 4/4 | | 6.5 | 59,003 | 53,467 |

3. Too easy or too hard? Still too easy, in both ways: the harder form cost no more than the first
   form or D5-D8. N fixed it at its first edit after reading the file once, before running the app
   (as the first form): the fix is the base's `child.kill()` in the listener, which `send()` of the
   same file has. ShlJS reproduced the report first this time (R4, the grep seen left), then made
   the base's `> ${res}`, as /zip and /log have it, at its first edit. Its report says "as the zip
   and log routes already do"; N's comment says closing the pipe stops grep only when it next
   writes. So both found it by comparing with the other routes, as the reviews did (N's review:
   "as `send()` does on line 70"; ShlJS's review: "as `/log` and `/zip` already do"). The
   listener that looks right did not mislead either. One run a way tells nothing of a difference
   between the ways.
