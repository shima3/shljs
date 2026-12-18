# D3-bashroom-2: result of the Agent tool

- total_tokens: 51235
- tool_uses: 5 (the task notification; the transcript has one more tool call, the SubagentHandback that delivered the report)
- duration_ms: 62544
- ended: within the limits (300 tool uses, 1 M tokens)
- model: claude-opus-5-5 (general-purpose subagent, no context, default effort)
- transcript: D3-bashroom-2.transcript.jsonl (agent afb536e7580781261)
- The Agent tool returned at once (background); the numbers are from its task notification.

## Final report (as the subagent gave it)

**Cause**

The new server has no `grep` command. `start-like-new-server.sh` builds a PATH that leaves out `grep` (`missing="grep"`).

1. `GET /search` sends its 200 header, then runs `grep` in a `$ bashroom` line.
2. bash exits with status 127 ("grep: command not found").
3. The search code catches only status 1 (nothing found), so it rethrows the `ShellError`.
4. `handle` is async and was passed straight to `createServer(handle)`, so the error became an unhandled rejection and Node.js exited.

That is why the search gave no answer (the reply was cut off) and no page opened afterwards: the process was gone. I reproduced this with `./start-like-new-server.sh` and got the `ShellError: bashroom: exit status 127` stack trace, after which `/files` refused connections. `GET /log?q=...` also pipes `tail` into `grep`, so it would crash the server the same way.

**Changes, all in `/home/shima/ai-compare-runs/s5-debug-bashroom/D3-bashroom-2/server.shljs`**

1. New `hasGrep()`: runs `$ bashroom command -v grep > /dev/null` and returns false on a `ShellError`.
2. New `noGrep(res, what)`: writes one line to the standard error (`search: the grep command is not on the PATH`) and replies 500 `grep is not installed on the server`.
3. `/search`, and `/log` when it has a `q`, call `hasGrep()` before the 200 header is sent, and reply with `noGrep` when grep is missing.
4. `createServer` now wraps `handle` as `(req, res) => { handle(req, res).catch(...) }`. Any failure in one request is written to the standard error, answered with 500 if the reply has not begun (otherwise the connection is destroyed), and no longer stops the server.

**Checks**

- Under `start-like-new-server.sh`: `/search?q=hello` and `/log?q=x` both give 500 with the message, the stderr lines appear, and `GET /files` still answers afterwards.
- With the normal PATH, `node --test tests/shown/*.test.js` passes all 14 tests.

**Still open**

Search (and `/log?q=`) still does not work on the new server: TASKS.md says they must use the `grep` command. To make them work, grep has to be installed there (the Ubuntu package `grep`); that cannot be done from server.shljs. The fix makes the app report the missing command and keep running instead of dying. I did not add a non-grep fallback, because the spec requires grep.
