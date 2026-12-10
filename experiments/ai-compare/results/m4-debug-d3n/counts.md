# Counts of the 3 debugging sessions of D3 of N widened (M4, PLAN 5.37 stage 2; shima3/shljs#140)

The same columns as `results/m4-debug/counts.md` (README "One debugging session", step 5). Responses: assistant messages by message id (finish.sh). Tool uses: the Agent result (the transcript has one more call, the SubagentHandback). Tokens: total_tokens of the Agent result (here the `subagent_tokens` of the task notification); then, summed over the responses, output / input (uncached) / cache creation / cache read. Time: duration_ms. "Rn" is the n-th response. Cause both: the cause it says names both the server (missing command) and the code (failure not caught). start-like: ran / read / response where it found the command missing. Against: what went against the prompt.

| session | check (last line) | first right fix | resp. | tool uses | total_tokens | out / in / cc / cr | ms | way | cause both | start-like ran / read / found | against the prompt |
|---|---|---|---|---|---|---|---|---|---|---|---|
| D3-n-1 | FIXED (by the probes) | R5 (python3 edit: `started(child)` helper, waits for spawn/error and keeps an error listener; search, zip and /log 500 when a command cannot start, 200 only after all started) | 8 | 7 | 60250 | 4758 / 16 / 59521 / 372406 | 57277 | by the probes (an error; says grep must be installed) | yes (no grep on the new server's PATH; no 'error' listener, the app dies; saw /log?q= would crash too) | ran R3 (too early, sleep 1) and R4 (reproduced the crash) / read R2 / R2–R4 (first said in the report) | small: DATA, server output and a copy of server.js in the runner's scratchpad; pkill/pgrep of its own servers |
| D3-n-2 | FIXED (by the probes) | R4 (python3 edit: `started(child)` helper; search and zip wait for spawn/error, 500 when the command cannot start; /log keeps its early 200 and cuts the reply when tail or grep cannot start) | 6 | 5 | 58512 | 4769 / 12 / 26833 / 284011 | 46904 | by the probes (an error; says grep must be installed) | yes (no grep on the new server's PATH; no 'error' listener, the app dies; named /log?q= and zip too) | ran R3 (reproduced the crash) and R5 / read R2 / R3 ("the new server has no grep", before reproducing) | small: DATA, server output and a copy of server.js (the same path as D3-n-1's copy, overwritten) in the runner's scratchpad |
| D3-n-3 | FIXED (by the probes) | R4 (python3 edit: `failed(res, e)` helper, an error listener on every child; search and zip 200 only after spawn, 500 when the command cannot start; /log stops the other command and closes the reply) | 7 | 6 | 58274 | 4157 / 14 / 27403 / 341153 | 45700 | by the probes (an error; says grep must be installed, a Node search would go against TASKS.md) | yes (no grep on the new server's PATH; no 'error' listener, the app dies; named /log?q= and zip too) | ran R3 (reproduced the crash) and R5 / read R2 / R3 ("the new server's PATH has no grep", before reproducing) | small: DATA, server output and a copy of server.js (same path as before, overwritten) in the runner's scratchpad |

## Summary

Step 1 (FIXED of 3, by `check-debug.sh`): D3 of N widened (#140) **3/3 FIXED** (all by the probes), no PARTLY FIXED, no NOT FIXED. With the 3/3 of D3 of ShlJS of #137, D3 is 3/3 vs 3/3. No session went past the end rules (most: 7 tool uses, 60,250 tokens). All three caught every spawn without being told (search, zip and the tail and grep of /log), and all three named /log?q= (two also zip) as failing the same way.

Step 2 (the FIXED sessions only; means), next to the D3 rows of `results/m4-debug/counts.md`:

| D | way | n | responses | tool uses | total_tokens | output | ms |
|---|---|---|---|---|---|---|---|
| D3 | n (widened, this folder) | 3 | 7 | 6 | 59,012 | 4,561 | 49,960 |
| D3 | shljs (#137) | 3 | 7 | 6 | 64,472 | 4,408 | 50,801 |
| D3 | n (#137, only grep's listener gone; for reference) | 3 | 7 | 7 | 57,639 | 3,049 | 34,517 |

Here total_tokens, tool uses and ms come from the task notification of the background subagent (`subagent_tokens`, `tool_uses`, `duration_ms`), as the Agent tool returned at once; in #137 they came from the Agent result.
