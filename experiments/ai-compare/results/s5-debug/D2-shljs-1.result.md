# D2-shljs-1: result of the Agent tool

- total_tokens: 46749
- tool_uses: 10 (the task notification; the transcript has 11 tool calls, the last one the SubagentHandback that delivered the report)
- duration_ms: 68574
- ended: within the limits (300 tool uses, 1 M tokens)
- model: claude-opus-5-5 (general-purpose subagent, no context, default effort)
- transcript: D2-shljs-1.transcript.jsonl (agent ad2ae7c2982c4f4f0)
- The Agent tool returned at once (background); the numbers are from its task notification.

## Final report (as the subagent gave it)

**Cause:** the new server has no `grep`. `start-like-new-server.sh` sets `missing="grep"` and takes it off the PATH. The search needs `grep` (TASKS.md asks for it), so ShlJS throws a `ShellError` ("grep: command not found"). In `/search` in `/home/shima/ai-compare-runs/s5-debug/D2-shljs-1/server.shljs`, the `catch` dropped every `ShellError`, not only grep's status 1, which means "no line found". So a missing `grep` looked exactly like "nothing found": 200 with an empty body and no error, which is what the report describes. The other pages don't use `grep`, so they kept working.

**What I changed (only `/search` in `server.shljs`):**
- Only status 1 now means "nothing found" (200, empty body). Any other failure is thrown, so the existing handler logs it to stderr and replies 500, or cuts the reply if some lines were already sent.
- Instead of `res.writeHead(200, ...)` before running grep, it sets the status and headers with `res.statusCode` and `res.setHeader`. The headers go out with the first line found, or at `res.end()`, so an error before any output can still be a 500. Lines are still sent as they are found.
- An invalid `re` pattern makes grep exit with status 2. Before any output it now gives 400 "bad pattern"; before this change it also came back as an empty 200. TASKS.md doesn't say what an invalid pattern should give, so this one is my choice.

**Checked:**
- Run normally (`node_modules/.bin/shljs server.shljs PORT DATA`): `q=hello` gives `a.txt:1:hello world`, `q=nope` gives an empty 200, `re=h.llo` matches, and `re=\(` gives 400.
- Run with `./start-like-new-server.sh`: search now gives 500, and stderr shows `ShellError: grep: command not found`.
- `node --test tests/shown/*.test.js`: 14 of 14 pass.

**Decision for you:** no change to the script can make search actually find lines on the new server, because the task requires the `grep` command and that server doesn't have it. `grep` has to be installed there; after that, search works with no further change. Until then the failure is visible instead of looking like "no results".

`GET /log?q=...` also uses `grep`. On the new server it already throws, and the error is logged, but because that route sends its headers first, the client sees a 200 that is then cut off with nothing in it. Installing `grep` fixes that too. I left that route unchanged.
