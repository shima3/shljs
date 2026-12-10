# D3-shljs-1: result of the Agent tool

- total_tokens: 67271
- tool_uses: 7 (the Agent result; the transcript has 8 tool calls, the last one the SubagentHandback that delivered the report)
- duration_ms: 50443
- ended: within the limits (300 tool uses, 1 M tokens)
- model: claude-opus-5-5 (general-purpose subagent, no context, default effort); ShlJS 0.3.0 from npm, REFERENCE.md sections 1 2 4 5 6 7 8 10 11
- transcript: D3-shljs-1.transcript.jsonl (agent a90ba29481a6bc560)

## Final report (as the subagent gave it)

**Cause.** The new server has no `grep`: `start-like-new-server.sh` deliberately leaves it off the PATH. When someone searches, `$ env -C ${files} grep ... > ${res}` throws a `ShellError` with status 127 ("grep: command not found"). The search handler only caught status 1 (nothing found) and threw everything else again. The handler was passed straight to `createServer(handle)`, so that error became an unhandled promise rejection, and Node ended the whole process. That is why the search got no answer and no page opened afterwards until the app was restarted. I reproduced the crash with the user's start script. The old server had `grep`, so nothing failed there.

**Changes (all in `/Users/shima/ai-compare-runs/m4-debug/D3-shljs-1/server.shljs`):**
- **Request errors no longer stop the app.** `createServer` now calls `handle(req, res).catch(...)`. The catch logs the error, replies 500 if no headers have been sent yet, and otherwise closes the response.
- **`/search`:** the 200 status and headers are now set with `res.statusCode`/`setHeader` instead of `writeHead`, so they go out with grep's first output. If grep fails before sending anything (for example status 127), the reply is a 500 saying "search failed: grep not found". If it fails after output has started, the response is closed. Status 1 still gives 200 with an empty body.
- **`/log`:** the `tail | grep` lines are wrapped in try/catch. The status has already been sent there, so on failure the error is logged and the response is closed. I checked that no `tail` process is left running afterwards.
- **`/zip`:** the `zip` line is wrapped the same way, as REFERENCE.md §6 recommends.

Commands still run as ShlJS command lines, not through `node:child_process`.

**Verified:**
- With `./start-like-new-server.sh`, a search now gets a 500 with that message, and `/files` still works afterwards.
- `/log?q=...` closes cleanly and leaves no `tail` running.
- `node --test tests/shown/*.test.js`: 14/14 pass.

Search, and `/log?q=` (which filters with grep), can only actually work once `grep` is on the new server's PATH, since TASKS.md says to use it. The fix makes the app report the problem instead of crashing. The original file is kept at `/private/tmp/claude-502/s/192644180596/scratchpad/server.shljs.orig`.
