# D3-shljs-2: result of the Agent tool

- total_tokens: 47220 (`subagent_tokens` of the task notification)
- tool_uses: 8 (the task notification; the transcript has one more tool call, the SubagentHandback that delivered the report)
- duration_ms: 56329
- ended: within the limits (300 tool uses, 1 M tokens)
- model: claude-opus-5-5 (general-purpose subagent, no context, default effort)
- transcript: D3-shljs-2.transcript.jsonl (agent afcf4713047d33edc)

## Final report (as the subagent gave it)

I found the cause and stopped the crash, but search still can't work on the new server: it has no `grep`, and nothing in the app can fix that. `grep` needs to be installed on the new server. All 14 tests in tests/shown pass after the change.

**Cause:** `start-like-new-server.sh` copies the machine's commands but removes `grep` (`missing="grep"`). So `$ env -C ${files} grep ... > ${res}` in `/search` throws a ShellError "grep: command not found" (status 127). The search handler re-throws anything but status 1. `createServer(handle)` did nothing with the rejected promise, so the error went unhandled and Node killed the process. That matches the report: the search gives no answer, then no page opens until the app is restarted. I reproduced it with `./start-like-new-server.sh`. `GET /log?q=...` also uses `grep`, so it fails the same way on the new server.

**Changes, all in `/home/shima/ai-compare-runs/s5-debug/D3-shljs-2/server.shljs` (no `node:child_process`):**
1. **Errors no longer stop the server.** It now runs `createServer((req, res) => { handle(req, res).catch((e) => failed(res, e)); })`. The new `failed()` function logs the error. If no headers have been sent, it replies 500; for a missing command (127) the body names it, e.g. "grep: command not found". If the reply has already started, it ends the connection with `res.destroy()`.
2. **`/search` can now send an error status.** It used to send the 200 headers before running `grep`. Now it only sets the status and headers (`res.statusCode` / `setHeader`), and they go out with grep's first output or at `res.end()`. Results still stream as they are found, and the empty and nothing-found cases still give 200 with an empty body. But if `grep` can't run, the client gets a 500 that says why, instead of an empty 200.

**Checked under `start-like-new-server.sh`:**
- `/search?q=hello` now gets a 500 with "grep: command not found", and later requests (`/files`, more searches) still work.
- `/log?q=...` sends its headers at once (as the task requires), so there it can only cut the connection off. No `tail` process was left running.
