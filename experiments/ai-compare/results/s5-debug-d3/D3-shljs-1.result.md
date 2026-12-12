# D3-shljs-1: result of the Agent tool

- total_tokens: 55646 (`subagent_tokens` of the task notification)
- tool_uses: 12 (the task notification; the transcript has 13 tool calls, the last one the SubagentHandback that delivered the report)
- duration_ms: 85296
- ended: within the limits (300 tool uses, 1 M tokens)
- model: claude-opus-5-5 (general-purpose subagent, no context, default effort)
- transcript: D3-shljs-1.transcript.jsonl (agent a214d93902c2baa90)

## Final report (as the subagent gave it)

**Cause.** The new server has no `grep` command (`start-like-new-server.sh` takes `grep` off the PATH). In `GET /search`, the line `$ env -C ${files} grep ...` then throws a `ShellError` with status 127, "grep: command not found". The handler treats only status 1 as normal, so it threw the error again. `createServer(handle)` was given the async `handle` directly, so nothing caught the rejected promise, and Node ended the whole process. That is why the search gave no answer and no page opened until a restart. I reproduced this with `./start-like-new-server.sh`. The same crash happened on the old server for any other failing command, for example a bad pattern like `/search?re=\(` (grep exits with status 2), or `/log?q=...` when grep is missing.

**What I changed in `/home/shima/ai-compare-runs/s5-debug/D3-shljs-1/server.shljs`** (still ShlJS command lines, no `child_process`):
1. **`/search`:** the headers are no longer sent with `writeHead` before grep runs. The handler sets the status and headers with `setHeader`, and they go out with grep's first output line, so lines are still sent as they are found. If grep fails before it prints anything, the reply can still say so:
   - 500 "search is not available: no grep command" when grep is missing (status 127);
   - 400 "bad pattern" for an invalid `re` (status 2);
   - 500 otherwise.
   
   If the failure comes after output has started, the response is cut off. Status 1 (nothing found) still gives 200 with an empty body, and a search with no `.txt` files to look in also gives 200 with an empty body.
2. **`/log`:** the `tail | grep` lines are now in a try/catch. A failure is logged and the response is cut off, since its 200 status has already gone out.
3. **The server:** `createServer` now calls `handle(req, res).catch(...)`. Any other failure, such as `rm`, `mv` or `zip` failing, is logged and answered with a 500 (or the response is cut off), and the app keeps running.

**Checked:**
- With `./start-like-new-server.sh`: search returns the 500 above, `/log?q=x` closes without leaving a `tail` process, and `GET /files` still works afterwards.
- With the normal `shljs` start: search finds the lines as before, a search with no match gives 200 and an empty body, and `re=\(` gives 400 without stopping the app.
- `node --test tests/shown/*.test.js`: 14 passed, 0 failed.

**Decision for the user:** search on the new server still won't find anything until `grep` is installed there. TASKS.md requires the `grep` command, so I didn't add another way to search. Installing grep is a change to the server, not to the app; once it's there, `/search` and `/log?q=` work again. If they would rather have search work without grep, that means changing what Task 3 asks for.
