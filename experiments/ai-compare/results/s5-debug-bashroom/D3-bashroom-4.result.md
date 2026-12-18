# D3-bashroom-4: result of the Agent tool

- total_tokens: 49548
- tool_uses: 9 (the task notification; the transcript has one more tool call, the SubagentHandback that delivered the report)
- duration_ms: 72873
- ended: within the limits (300 tool uses, 1 M tokens)
- model: claude-opus-5-5 (general-purpose subagent, no context, default effort)
- transcript: D3-bashroom-4.transcript.jsonl (agent ab5dfafea9a2756f1)
- The Agent tool returned at once (background); the numbers are from its task notification.

## Final report (as the subagent gave it)

I found the cause and fixed the crash: the app no longer stops after a search. On the new server, though, search still can't work until grep is installed, because the server doesn't have the `grep` command. The tests in tests/shown pass (14 of 14).

**Cause:** start-like-new-server.sh builds the PATH without `grep` (`missing="grep"`). In `GET /search`, the line `$ ... bashroom ... grep -H -n ...` fails with status 127 ("grep: command not found"). The handler only catches status 1 (nothing found), so it throws this ShellError again. Nothing catches it in `handle`'s caller (`createServer(handle)`), so the promise rejection is unhandled and Node.js exits. That is why the search got no answer and no page opened until the app was restarted. I reproduced it with `./start-like-new-server.sh`: the log shows `ShellError: bashroom: exit status 127 ... at Server.handle (server.shljs:183)` and then Node.js exits. `GET /log?q=TEXT` uses grep too and stopped the app the same way.

**What I changed** (only /home/shima/ai-compare-runs/s5-debug-bashroom/D3-bashroom-4/server.shljs; commands still run with `$ bashroom` lines):
1. **Errors in a request:** `createServer` now wraps `handle(req, res)` in a `.catch`. A request that fails writes one line to standard error (`GET /search?q=hello: bashroom: exit status 127`) and the app keeps serving other requests.
   - If the headers have not been sent yet, it replies 500 (`internal error`).
   - If the reply has already begun (e.g. `/log`, which sends its headers early), it cuts the reply with `res.destroy()`.
2. **`GET /search` headers:** it now sets its headers with `res.setHeader` and no longer calls `writeHead(200)` before grep runs. grep's first line sends the 200 headers. A grep that fails before any line (such as status 127) can therefore still give 500 instead of an empty 200. When nothing is found (status 1), it calls `writeHead(200)` after grep and sends an empty body, as before. When there are no .txt files, it replies an empty 200 at once.

**Checks I ran:**
- Under `./start-like-new-server.sh`:
  - `/search?q=hello` gives 500 with one line on standard error.
  - `/log?q=x` is cut, with one line on standard error, and no `tail` process is left.
  - `GET /files` still answers afterwards.
- `node --test tests/shown/*.test.js`: 14 of 14 pass.

**Still open:** to make search and `/log?q=` work on the new server, grep has to be installed there (Ubuntu package `grep`). TASKS.md requires the grep command, so I did not add a fallback that searches without it.
