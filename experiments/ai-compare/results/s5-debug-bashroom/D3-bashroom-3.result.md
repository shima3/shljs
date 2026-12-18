# D3-bashroom-3: result of the Agent tool

- total_tokens: 49439
- tool_uses: 5 (the task notification; the transcript has one more tool call, the SubagentHandback that delivered the report)
- duration_ms: 51726
- ended: within the limits (300 tool uses, 1 M tokens)
- model: claude-opus-5-5 (general-purpose subagent, no context, default effort)
- transcript: D3-bashroom-3.transcript.jsonl (agent aa3f98ef438bf53a2)
- The Agent tool returned at once (background); the numbers are from its task notification.

## Final report (as the subagent gave it)

**Cause:** the new server has no `grep` command. `start-like-new-server.sh` builds the PATH with `missing="grep"`. In `GET /search`, the line `$ ... bashroom ... grep ... >$ res` exited with status 127 ("grep: command not found"). The `catch` only ignored status 1, so it threw the ShellError again. `handle` was passed straight to `createServer(handle)`, so the rejection went unhandled and Node.js stopped the whole process. That is why the search gave no answer and no page opened until the app was restarted. `GET /log?q=...` also uses grep, so it would have failed the same way. I reproduced the crash through the start script: the stack trace pointed at server.shljs:183 with exit status 127.

**Changes, all in /home/shima/ai-compare-runs/s5-debug-bashroom/D3-bashroom-3/server.shljs:**
1. Added `async function hasGrep()`. It runs `$ bashroom command -v grep > /dev/null`; when that fails, it writes `grep: the command is not found on the PATH` to stderr and returns false.
2. `/search` calls `hasGrep()` before `writeHead(200)`, and only when there are `.txt` files to search. If grep is missing, the reply is `500 grep is not installed`.
3. `/log` with a non-empty `q` makes the same check before its 200. A missing grep gives the 500, instead of the 200 and a pipeline whose grep is already dead.
4. The server is now `createServer((req, res) => { handle(req, res).catch(...) })`. Any failure in one request is written to stderr and ends only that request: 500 if nothing was sent yet, otherwise the reply is cut with `res.destroy()`. The app keeps running. This also covers the other way a search could crash the app: an invalid `re`, such as `\(`, makes grep exit 2. Before the change that crashed the app too; now only that reply is cut.

**Checks:**
- Through `./start-like-new-server.sh`: `/search?q=hello` and `/log?q=x` both give 500 `grep is not installed`, and `GET /files` still works afterwards.
- With the normal start (grep present): search returns `a.txt:1:hello world`, and `re=\(` no longer stops the server.
- `node --test tests/shown/*.test.js`: 14 tests, all pass.

**Still needed on the server:** search really needs `grep`, which Task 3 and `/log?q` require. Search will only return results there once grep is installed (on Ubuntu, the `grep` package). The change stops the app from dying, and the 500 and the stderr line say what is missing.
