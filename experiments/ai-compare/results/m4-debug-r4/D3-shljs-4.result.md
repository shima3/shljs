# D3-shljs-4: result of the Agent tool

- total_tokens: 66350 (subagent_tokens of the task notification; the Agent tool returned at once and the subagent ran in the background, as in #141)
- tool_uses: 8 (the task notification; the transcript has one more tool call, the SubagentHandback that delivered the report)
- duration_ms: 66981
- ended: within the limits (300 tool uses, 1 M tokens)
- model: claude-opus-5-5 (general-purpose subagent, no context, default effort)
- transcript: D3-shljs-4.transcript.jsonl (agent af6c09f574ed35463)

## Final report (as the subagent gave it)

**Cause.** The new server has no `grep`. `start-like-new-server.sh` builds a PATH that leaves it out, with `missing="grep"`. In `server.shljs`, the `/search` handler runs `$ env -C ${files} grep ...` inside a `try`, but the `catch` only handled status 1 ("nothing found"). Anything else was rethrown. Without grep, the status is 127 ("grep: command not found"), so the error came out of the async request handler. Nothing caught it, and Node treated it as an unhandled rejection and stopped the whole process. That is why the search gave no answer and no page opened afterwards until the app was restarted. I reproduced this with `./start-like-new-server.sh`: the process exits with `ShellError: grep: command not found`. `/log?q=...`, which pipes into `grep`, would have stopped the app the same way.

**What I changed in `/Users/shima/ai-compare-runs/m4-debug-r4/D3-shljs-4/server.shljs`:**
1. **`/search`**
   - It now sets its headers with `res.statusCode` and `setHeader` instead of `writeHead`. The 200 headers go out with grep's first output, or at `res.end()`, so a grep failure before any output can still get a proper error reply.
   - In the `catch`, status 1 is still "nothing found" (200, empty body).
   - Status 2 with `re` (a bad BRE such as `\(`) gives 400 "bad pattern". Before this change, that case also stopped the app on any server.
   - Any other failure, such as 127 for a missing grep, is logged and gives 500 with `search failed: grep: command not found`.
   - If output was already sent, the reply is destroyed.
   - The search still uses `$ ... grep ... > ${res}` command lines, not `child_process`.
2. **Every request:** `createServer(handle)` became `createServer((req, res) => { handle(req, res).catch(...) })`. Any error in a request is now written to stderr and only that reply ends: 500 if no headers were sent yet, otherwise the connection is dropped. The app keeps running.

**Checked:**
- Under `./start-like-new-server.sh`, a search now returns 500 with "grep: command not found", and the app keeps serving `/files` afterwards.
- `/log?q=x` ends cleanly there too, with no `tail` process left running.
- With the normal PATH, search works (`a.txt:1:hello`), and `re=\(` gives 400.
- `node --test tests/shown/*.test.js`: 14 of 14 pass.

**Still needed:** search, and `/log?q=`, can only return results where `grep` exists, because TASKS.md requires the `grep` command. To get search working again on the new server, `grep` has to be installed or put on the app's PATH there. The fix stops the crash and makes the reply state the cause, but it cannot supply the missing command.
